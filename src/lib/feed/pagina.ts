// Quais posts entram em cada página do feed. Uma consulta só junta comunicados e atividades,
// ordena por publicação (mais novo primeiro; no empate, pela chave) e corta no cursor. Os
// detalhes de cada post vêm depois, em lote (posts.ts e montagem.ts).
//
// Evento para várias turmas aparece uma vez, pelo registro canônico (menor id do envio, com
// COLLATE "C" para bater com a comparação do JavaScript em posts.ts).
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { codificarCursor, type Cursor } from "./regras"
import type { ChaveDoPost } from "./posts"

export interface PaginaDeChaves {
  chaves: ChaveDoPost[]
  proximoCursor: string | null
}

interface Linha {
  origem: "comunicado" | "atividade"
  id: string
  publicado: string
}

// Atividades publicadas para os pais, um item por envio. `filtro` restringe os registros.
const atividadesPublicadas = (schoolId: string, filtro: Prisma.Sql) => Prisma.sql`
  SELECT 'atividade'::text AS origem, e.canonico AS id, MAX(e.published_at) AS publicado
  FROM (
    SELECT t.published_at,
      CASE
        WHEN t.group_id IS NULL THEN t.id COLLATE "C"
        ELSE (SELECT MIN(g.id COLLATE "C") FROM activities g WHERE g.school_id = t.school_id AND g.group_id = t.group_id)
      END AS canonico
    FROM activities t
    WHERE t.school_id = ${schoolId} AND t.send_to_parents AND t.published_at IS NOT NULL ${filtro}
  ) e
  GROUP BY e.canonico`

async function paginar(visiveis: Prisma.Sql, cursor: Cursor | null, limite: number): Promise<PaginaDeChaves> {
  // published_at é timestamp(3) sem fuso, gravado em UTC: o texto ISO do cursor volta direto
  const depoisDoCursor = cursor
    ? Prisma.sql`WHERE v.publicado < ${cursor.publicadoEm}::timestamp(3)
        OR (v.publicado = ${cursor.publicadoEm}::timestamp(3) AND (v.origem || ':' || v.id) COLLATE "C" < ${cursor.chave})`
    : Prisma.empty

  const linhas = await prisma.$queryRaw<Linha[]>`
    WITH visiveis AS (${visiveis})
    SELECT v.origem, v.id, to_char(v.publicado, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS publicado
    FROM visiveis v
    ${depoisDoCursor}
    ORDER BY v.publicado DESC, (v.origem || ':' || v.id) COLLATE "C" DESC
    LIMIT ${limite + 1}`

  const pagina = linhas.slice(0, limite)
  const ultima = pagina.at(-1)
  return {
    chaves: pagina.map((l) => ({ origem: l.origem, id: l.id })),
    proximoCursor:
      linhas.length > limite && ultima ? codificarCursor({ publicadoEm: ultima.publicado, chave: `${ultima.origem}:${ultima.id}` }) : null,
  }
}

/**
 * Feed do responsável: os comunicados de que ele é destinatário na plataforma e as atividades
 * publicadas das turmas dos filhos. Com `filho`, só o que se refere a esse filho.
 */
export async function paginaDoResponsavel(opcoes: {
  userId: string
  schoolId: string
  turmas: string[]
  filho: { id: string; classId: string | null } | null
  cursor: Cursor | null
  limite: number
}): Promise<PaginaDeChaves> {
  const { userId, schoolId, filho } = opcoes
  const turmas = filho ? (filho.classId ? [filho.classId] : []) : opcoes.turmas

  const doFilho = filho
    ? Prisma.sql`AND (a.audience_type = 'ALL_SCHOOL'
        OR (a.audience_type = 'CLASS' AND a.class_id = ${filho.classId})
        OR (a.audience_type = 'STUDENT' AND a.student_id = ${filho.id}))`
    : Prisma.empty

  const visiveis = Prisma.sql`
    SELECT 'comunicado'::text AS origem, a.id COLLATE "C" AS id, a.published_at AS publicado
    FROM announcement_recipients r
    JOIN announcements a ON a.id = r.announcement_id
    WHERE r.user_id = ${userId} AND r.provider = 'PLATFORM'
      AND a.school_id = ${schoolId} AND a.published_at IS NOT NULL ${doFilho}
    UNION ALL
    ${atividadesPublicadas(schoolId, Prisma.sql`AND t.class_id = ANY(${turmas}::text[])`)}`

  return paginar(visiveis, opcoes.cursor, opcoes.limite)
}

/**
 * Feed da escola. Sem turma: tudo o que a pessoa acompanha (professor: comunicados para a escola
 * toda, para as turmas dele ou dele mesmo, e as atividades das turmas dele). Com turma: o que as
 * famílias daquela turma veem.
 */
export async function paginaDaEscola(opcoes: {
  userId: string
  schoolId: string
  // null = admin e secretaria (todas as turmas)
  turmasDoProfessor: string[] | null
  turma: string | null
  cursor: Cursor | null
  limite: number
}): Promise<PaginaDeChaves> {
  const { userId, schoolId, turmasDoProfessor, turma } = opcoes

  const doProfessor = turmasDoProfessor
    ? Prisma.sql`AND (a.created_by_id = ${userId} OR a.audience_type = 'ALL_SCHOOL'
        OR (a.audience_type = 'CLASS' AND a.class_id = ANY(${turmasDoProfessor}::text[])))`
    : Prisma.empty
  const daTurma = turma
    ? Prisma.sql`AND (a.audience_type = 'ALL_SCHOOL'
        OR (a.audience_type = 'CLASS' AND a.class_id = ${turma})
        OR (a.audience_type = 'STUDENT' AND EXISTS (SELECT 1 FROM students s WHERE s.id = a.student_id AND s.class_id = ${turma})))`
    : Prisma.empty
  const atividades = turma
    ? Prisma.sql`AND t.class_id = ${turma}`
    : turmasDoProfessor
      ? Prisma.sql`AND t.class_id = ANY(${turmasDoProfessor}::text[])`
      : Prisma.empty

  const visiveis = Prisma.sql`
    SELECT 'comunicado'::text AS origem, a.id COLLATE "C" AS id, a.published_at AS publicado
    FROM announcements a
    WHERE a.school_id = ${schoolId} AND a.published_at IS NOT NULL ${doProfessor} ${daTurma}
    UNION ALL
    ${atividadesPublicadas(schoolId, atividades)}`

  return paginar(visiveis, opcoes.cursor, opcoes.limite)
}
