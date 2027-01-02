// Monta os itens do feed a partir dos posts carregados, com leitura, reações e presença.
// Tudo em lote: um punhado de consultas por página, qualquer que seja o tamanho dela.
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import type { Familia, Escopo, Post } from "./posts"
import {
  alunosDoPost,
  presencaEncerrada,
  resumirPresenca,
  respostaDoBanco,
  SEM_TURMA,
  type AlunoDestinatario,
  type RespostaGravada,
} from "./regras"
import type {
  ItemDoFeed,
  ItemDoFeedDaEscola,
  PresencaDoPost,
  Reacao,
  ReacoesDoPost,
  RespostaDePresenca,
  ResumoDePresenca,
} from "./tipos"

const chaveDeComunicado = (id: string) => `comunicado:${id}`
const chaveDeAtividade = (id: string) => `atividade:${id}`

/** Filtro das linhas (reações, presença) que pertencem aos posts. */
export function dosPosts(posts: Post[]): Prisma.PostReactionWhereInput & Prisma.EventRsvpWhereInput {
  const comunicados = posts.filter((p) => p.origem === "comunicado").map((p) => p.id)
  const atividades = posts.filter((p) => p.origem === "atividade").map((p) => p.id)
  return { OR: [{ announcementId: { in: comunicados } }, { activityId: { in: atividades } }] }
}

const chaveDaLinha = (linha: { announcementId: string | null; activityId: string | null }) =>
  linha.announcementId ? chaveDeComunicado(linha.announcementId) : chaveDeAtividade(linha.activityId!)

/** O post onde a reação ou a resposta de presença fica gravada. */
export const colunaDoPost = (post: Post) =>
  post.origem === "comunicado" ? { announcementId: post.id } : { activityId: post.id }

function itemBase(post: Post): Omit<ItemDoFeed, "filhos" | "lido" | "cienteEm" | "reacoes" | "presenca"> {
  return {
    chave: post.chave,
    origem: post.origem,
    tipo: post.tipo,
    id: post.id,
    titulo: post.titulo,
    texto: post.texto,
    publicadoEm: (post.publicadoEm ?? new Date(0)).toISOString(),
    autor: post.autor,
    turma: post.turma,
    categoria: post.categoria,
    materia: post.materia,
    data: post.data?.toISOString() ?? null,
    pedeCiente: post.pedeCiente,
    permiteResposta: post.permiteResposta,
  }
}

// ---------------------------------------------------------------------------
// Reações
// ---------------------------------------------------------------------------

type Contagem = Partial<Record<Reacao, number>>

function contar(reacoes: { reaction: Reacao }[]): { total: number; contagem: Contagem } {
  const contagem: Contagem = {}
  for (const { reaction } of reacoes) contagem[reaction] = (contagem[reaction] ?? 0) + 1
  return { total: reacoes.length, contagem }
}

/** Reações de cada post, para o responsável: só as contagens (agrupadas no banco) e a dele. */
export async function reacoesParaFamilia(userId: string, posts: Post[]): Promise<Map<string, ReacoesDoPost>> {
  const resultado = new Map<string, ReacoesDoPost>()
  if (posts.length === 0) return resultado
  const comunicados = posts.filter((p) => p.origem === "comunicado").map((p) => p.id)
  const atividades = posts.filter((p) => p.origem === "atividade").map((p) => p.id)

  const [porComunicado, porAtividade, minhas] = await Promise.all([
    comunicados.length === 0
      ? []
      : prisma.postReaction.groupBy({
          by: ["announcementId", "reaction"],
          where: { announcementId: { in: comunicados } },
          _count: { _all: true },
        }),
    atividades.length === 0
      ? []
      : prisma.postReaction.groupBy({
          by: ["activityId", "reaction"],
          where: { activityId: { in: atividades } },
          _count: { _all: true },
        }),
    prisma.postReaction.findMany({
      where: { userId, ...dosPosts(posts) },
      select: { announcementId: true, activityId: true, reaction: true },
    }),
  ])

  const contagens = new Map<string, { total: number; contagem: Contagem }>()
  const somar = (chave: string, reacao: Reacao, quantas: number) => {
    const doPost = contagens.get(chave) ?? { total: 0, contagem: {} }
    doPost.contagem[reacao] = (doPost.contagem[reacao] ?? 0) + quantas
    doPost.total += quantas
    contagens.set(chave, doPost)
  }
  for (const g of porComunicado) somar(chaveDeComunicado(g.announcementId!), g.reaction, g._count._all)
  for (const g of porAtividade) somar(chaveDeAtividade(g.activityId!), g.reaction, g._count._all)
  const minha = new Map(minhas.map((r) => [chaveDaLinha(r), r.reaction]))

  for (const post of posts) {
    resultado.set(post.chave, {
      permitidas: post.permiteReacoes,
      ...(contagens.get(post.chave) ?? { total: 0, contagem: {} }),
      minha: minha.get(post.chave) ?? null,
    })
  }
  return resultado
}

// ---------------------------------------------------------------------------
// Responsável
// ---------------------------------------------------------------------------

/** Os filhos do responsável a quem o post se refere. */
export const filhosDoPost = (familia: Familia, post: Post) => alunosDoPost(post.publico, familia.filhos)

/** A presença do post para o responsável: uma linha por filho destinatário. */
export function presencaParaFamilia(
  familia: Familia,
  post: Post,
  respostas: Array<{ studentId: string; response: "ATTENDING" | "NOT_ATTENDING"; guests: number }>,
  agora = new Date(),
): PresencaDoPost | null {
  if (!post.pedePresenca) return null
  const porAluno = new Map(respostas.map((r) => [r.studentId, r]))
  return {
    prazo: post.prazo?.toISOString() ?? null,
    encerrada: presencaEncerrada(post.prazo, agora),
    respostas: filhosDoPost(familia, post).map((filho) => {
      const gravada = porAluno.get(filho.id)
      const resposta: RespostaDePresenca | null = gravada ? respostaDoBanco(gravada.response) : null
      return { studentId: filho.id, aluno: filho.nome, resposta, pessoas: resposta === "VOU" ? gravada!.guests : 0 }
    }),
  }
}

/** Respostas de presença dos filhos nos posts, por chave do post. */
export async function respostasDaFamilia(familia: Familia, posts: Post[]) {
  const comPresenca = posts.filter((p) => p.pedePresenca)
  const porPost = new Map<string, Array<{ studentId: string; response: "ATTENDING" | "NOT_ATTENDING"; guests: number }>>()
  if (comPresenca.length === 0 || familia.filhos.length === 0) return porPost
  const linhas = await prisma.eventRsvp.findMany({
    where: { studentId: { in: familia.filhos.map((f) => f.id) }, ...dosPosts(comPresenca) },
    select: { announcementId: true, activityId: true, studentId: true, response: true, guests: true },
  })
  for (const linha of linhas) porPost.set(chaveDaLinha(linha), [...(porPost.get(chaveDaLinha(linha)) ?? []), linha])
  return porPost
}

export async function itensDaFamilia(familia: Familia, posts: Post[]): Promise<ItemDoFeed[]> {
  if (posts.length === 0) return []
  const comunicados = posts.filter((p) => p.origem === "comunicado").map((p) => p.id)
  const registros = posts.flatMap((p) => p.registros)
  const canonicoDoRegistro = new Map(
    posts.flatMap((p) => p.registros.map((r) => [r.id, p.id] as const)),
  )

  const [leiturasDeComunicados, leiturasDeAtividades, reacoes, respostas] = await Promise.all([
    comunicados.length === 0
      ? []
      : prisma.announcementRecipient.findMany({
          where: { userId: familia.userId, provider: "PLATFORM", announcementId: { in: comunicados } },
          select: { announcementId: true, readAt: true, confirmedAt: true },
        }),
    registros.length === 0
      ? []
      : prisma.activityRecipient.findMany({
          where: { userId: familia.userId, provider: "PLATFORM", activityId: { in: registros.map((r) => r.id) } },
          select: { activityId: true, readAt: true },
        }),
    reacoesParaFamilia(familia.userId, posts),
    respostasDaFamilia(familia, posts),
  ])

  const leituraDoComunicado = new Map(leiturasDeComunicados.map((l) => [l.announcementId, l]))
  // Evento para várias turmas: lido se o responsável abriu qualquer registro do envio
  const atividadesLidas = new Set(
    leiturasDeAtividades.filter((l) => l.readAt !== null).map((l) => canonicoDoRegistro.get(l.activityId)),
  )

  return posts.map((post) => {
    const leitura = post.origem === "comunicado" ? leituraDoComunicado.get(post.id) : undefined
    return {
      ...itemBase(post),
      filhos: filhosDoPost(familia, post).map((f) => ({ id: f.id, nome: f.nome })),
      lido: post.origem === "comunicado" ? Boolean(leitura?.readAt) : atividadesLidas.has(post.id),
      cienteEm: leitura?.confirmedAt?.toISOString() ?? null,
      reacoes: reacoes.get(post.chave)!,
      presenca: presencaParaFamilia(familia, post, respostas.get(post.chave) ?? []),
    }
  })
}

// ---------------------------------------------------------------------------
// Escola
// ---------------------------------------------------------------------------

interface AlunoDaEscola {
  id: string
  nome: string
  classId: string | null
  turma: string
  responsaveis: string[]
}

/** Alunos ativos da escola, com a turma e os responsáveis (ids de usuário). */
async function alunosDaEscola(schoolId: string): Promise<AlunoDaEscola[]> {
  const alunos = await prisma.student.findMany({
    where: { schoolId, status: "ACTIVE" },
    select: {
      id: true,
      classId: true,
      user: { select: { name: true } },
      class: { select: { name: true } },
      studentParents: { select: { parent: { select: { userId: true } } } },
    },
  })
  return alunos.map((a) => ({
    id: a.id,
    nome: a.user.name,
    classId: a.classId,
    turma: a.class?.name ?? SEM_TURMA,
    responsaveis: a.studentParents.map((sp) => sp.parent.userId),
  }))
}

/** Tudo o que a escola acompanha de uma lista de posts: destinatários, leituras, reações e presença. */
export async function dadosDaEscola(schoolId: string, posts: Post[], escopo: Escopo) {
  const comunicados = posts.filter((p) => p.origem === "comunicado").map((p) => p.id)
  const registros = posts.flatMap((p) => p.registros)
  const canonicoDoRegistro = new Map(posts.flatMap((p) => p.registros.map((r) => [r.id, p.id] as const)))
  const comPresenca = posts.filter((p) => p.pedePresenca)
  const precisaDeAlunos = escopo.turmas !== null || comPresenca.length > 0

  const [destinatariosDeComunicados, destinatariosDeAtividades, reacoes, respostas, alunos] = await Promise.all([
    comunicados.length === 0
      ? []
      : prisma.announcementRecipient.findMany({
          where: { provider: "PLATFORM", announcementId: { in: comunicados } },
          select: { announcementId: true, userId: true, readAt: true },
        }),
    registros.length === 0
      ? []
      : prisma.activityRecipient.findMany({
          where: { provider: "PLATFORM", activityId: { in: registros.map((r) => r.id) } },
          select: { activityId: true, userId: true, readAt: true },
        }),
    posts.length === 0
      ? []
      : prisma.postReaction.findMany({
          where: dosPosts(posts),
          select: { announcementId: true, activityId: true, userId: true, reaction: true, updatedAt: true, user: { select: { name: true } } },
          orderBy: { updatedAt: "desc" },
        }),
    comPresenca.length === 0
      ? []
      : prisma.eventRsvp.findMany({
          where: dosPosts(comPresenca),
          select: {
            announcementId: true,
            activityId: true,
            studentId: true,
            response: true,
            guests: true,
            updatedAt: true,
            respondedBy: { select: { name: true } },
            student: { select: { classId: true, user: { select: { name: true } }, class: { select: { name: true } } } },
          },
        }),
    precisaDeAlunos ? alunosDaEscola(schoolId) : [],
  ])

  // Responsáveis dentro do escopo (professor: só famílias das turmas dele)
  const turmasDoResponsavel = new Map<string, Set<string>>()
  for (const aluno of alunos) {
    if (!aluno.classId) continue
    for (const r of aluno.responsaveis) turmasDoResponsavel.set(r, (turmasDoResponsavel.get(r) ?? new Set()).add(aluno.classId))
  }
  const turmasDoEscopo = escopo.turmas ? new Set(escopo.turmas) : null
  const noEscopo = (userId: string) =>
    turmasDoEscopo === null || [...(turmasDoResponsavel.get(userId) ?? [])].some((t) => turmasDoEscopo.has(t))
  const turmaNoEscopo = (classId: string | null) => turmasDoEscopo === null || (classId !== null && turmasDoEscopo.has(classId))

  // Destinatários na plataforma por post: cada responsável uma vez (lido em qualquer registro do envio)
  const leituras = new Map<string, Map<string, boolean>>()
  const anotar = (chave: string, userId: string, leu: boolean) => {
    const doPost = leituras.get(chave) ?? new Map<string, boolean>()
    doPost.set(userId, (doPost.get(userId) ?? false) || leu)
    leituras.set(chave, doPost)
  }
  for (const d of destinatariosDeComunicados) anotar(chaveDeComunicado(d.announcementId), d.userId, d.readAt !== null)
  for (const d of destinatariosDeAtividades) {
    anotar(chaveDeAtividade(canonicoDoRegistro.get(d.activityId)!), d.userId, d.readAt !== null)
  }

  const reacoesPorPost = new Map<string, typeof reacoes>()
  for (const r of reacoes) {
    if (!noEscopo(r.userId)) continue
    reacoesPorPost.set(chaveDaLinha(r), [...(reacoesPorPost.get(chaveDaLinha(r)) ?? []), r])
  }

  const respostasPorPost = new Map<string, RespostaGravada[]>()
  for (const r of respostas) {
    if (!turmaNoEscopo(r.student.classId)) continue
    const gravada: RespostaGravada = {
      studentId: r.studentId,
      aluno: r.student.user.name,
      turmaId: r.student.classId,
      turma: r.student.class?.name ?? SEM_TURMA,
      resposta: respostaDoBanco(r.response),
      pessoas: r.guests,
      respondidoPor: r.respondedBy.name,
      respondidoEm: r.updatedAt,
    }
    respostasPorPost.set(chaveDaLinha(r), [...(respostasPorPost.get(chaveDaLinha(r)) ?? []), gravada])
  }

  /** Alunos que recebem o post, dentro do escopo. No comunicado, só os que têm responsável destinatário. */
  const alunosDestinatarios = (post: Post): AlunoDestinatario[] => {
    const destinatarios = leituras.get(post.chave) ?? new Map<string, boolean>()
    const candidatos =
      post.origem === "comunicado" ? alunos.filter((a) => a.responsaveis.some((r) => destinatarios.has(r))) : alunos
    return alunosDoPost(post.publico, candidatos)
      .filter((a) => turmaNoEscopo(a.classId))
      .map((a) => ({ studentId: a.id, aluno: a.nome, turmaId: a.classId, turma: a.turma }))
  }

  /** Responsáveis dos alunos que ainda não responderam (para o lembrete). */
  const responsaveisSemResposta = (post: Post): string[] => {
    const responderam = new Set((respostasPorPost.get(post.chave) ?? []).map((r) => r.studentId))
    const pendentes = new Set(alunosDestinatarios(post).filter((a) => !responderam.has(a.studentId)).map((a) => a.studentId))
    const destinatarios = leituras.get(post.chave)
    const ids = new Set<string>()
    for (const aluno of alunos) {
      if (!pendentes.has(aluno.id)) continue
      for (const r of aluno.responsaveis) {
        // Comunicado: só quem recebeu o post na plataforma (e pode responder por lá)
        if (post.origem === "comunicado" && !destinatarios?.has(r)) continue
        ids.add(r)
      }
    }
    return [...ids]
  }

  const resumoDaPresenca = (post: Post): ResumoDePresenca | null =>
    post.pedePresenca
      ? resumirPresenca(post.prazo, alunosDestinatarios(post), respostasPorPost.get(post.chave) ?? [], post.ultimoLembreteEm)
      : null

  const reacoesDoPost = (post: Post) => reacoesPorPost.get(post.chave) ?? []

  const resumo = (post: Post): ItemDoFeedDaEscola["resumo"] => {
    const doPost = [...(leituras.get(post.chave) ?? new Map<string, boolean>()).entries()].filter(([userId]) => noEscopo(userId))
    return {
      destinatarios: doPost.length,
      leram: doPost.filter(([, leu]) => leu).length,
      reacoes: reacoesDoPost(post).length,
      presenca: resumoDaPresenca(post)?.totais ?? null,
    }
  }

  return { resumo, resumoDaPresenca, reacoesDoPost, responsaveisSemResposta }
}

export async function itensDaEscola(schoolId: string, posts: Post[], escopo: Escopo): Promise<ItemDoFeedDaEscola[]> {
  if (posts.length === 0) return []
  const dados = await dadosDaEscola(schoolId, posts, escopo)
  const agora = new Date()
  return posts.map((post) => ({
    ...itemBase(post),
    filhos: [],
    lido: false,
    cienteEm: null,
    reacoes: { permitidas: post.permiteReacoes, ...contar(dados.reacoesDoPost(post)), minha: null },
    presenca: post.pedePresenca
      ? { prazo: post.prazo?.toISOString() ?? null, encerrada: presencaEncerrada(post.prazo, agora), respostas: [] }
      : null,
    resumo: dados.resumo(post),
  }))
}
