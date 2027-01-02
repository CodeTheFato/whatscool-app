// Carrega os posts do feed (comunicados e atividades) e diz quem pode ver cada um.
//
// Evento da escola para várias turmas: um registro de atividade por turma, todos com o mesmo
// groupId. No feed ele é um post só, identificado pelo registro de menor id do envio (o
// "canônico"): é nele que ficam as reações e as respostas de presença. Qualquer id do envio
// abre o mesmo post.
import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { chaveDoPost, type OrigemDoPost, type TipoDoPost } from "./tipos"
import { prazoDaPresenca, tipoDaAtividade, type PublicoDoPost } from "./regras"

export interface ChaveDoPost {
  origem: OrigemDoPost
  id: string
}

type Papel = "ADMIN" | "SECRETARY" | "TEACHER"

export interface Post {
  origem: OrigemDoPost
  // Comunicado: o id. Atividade: o registro canônico do envio.
  id: string
  chave: string
  schoolId: string
  tipo: TipoDoPost
  titulo: string
  texto: string
  // null = não publicado para os pais (atividade sem sendToParents): fica fora do feed
  publicadoEm: Date | null
  autor: { nome: string; papel: Papel }
  turma: { id: string; nome: string } | null
  categoria: string | null
  materia: string | null
  data: Date | null
  pedeCiente: boolean
  permiteResposta: boolean
  permiteReacoes: boolean
  pedePresenca: boolean
  prazo: Date | null
  // Último lembrete de presença pelo WhatsApp
  ultimoLembreteEm: Date | null
  publico: PublicoDoPost
  // Comunicado: quem publicou. Atividade: null.
  criadoPor: string | null
  // Atividade: os registros do envio (um por turma). Comunicado: vazio.
  registros: Array<{ id: string; classId: string }>
  // Para o WhatsApp do lembrete
  whatsapp: { audienceType: string; classId: string | null; studentId: string | null; categoria: string; permiteResposta: boolean }
}

const PAPEIS: Papel[] = ["ADMIN", "SECRETARY", "TEACHER"]
const papelDoAutor = (role: string): Papel => (PAPEIS.includes(role as Papel) ? (role as Papel) : "SECRETARY")

/** O menor id (ordem de bytes, igual ao COLLATE "C" das consultas) */
const menorId = (ids: string[]) => ids.reduce((menor, id) => (id < menor ? id : menor))

/**
 * Carrega os posts pedidos, da escola. Atividades podem vir por qualquer registro do envio; o
 * resultado sai pela chave canônica ("atividade:<id canônico>"), sem repetir o envio.
 */
export async function carregarPosts(schoolId: string, chaves: ChaveDoPost[]): Promise<Map<string, Post>> {
  const idsDeComunicados = [...new Set(chaves.filter((c) => c.origem === "comunicado").map((c) => c.id))]
  const idsDeAtividades = [...new Set(chaves.filter((c) => c.origem === "atividade").map((c) => c.id))]
  const posts = new Map<string, Post>()

  const [comunicados, atividades] = await Promise.all([
    idsDeComunicados.length === 0
      ? []
      : prisma.announcement.findMany({
          where: { id: { in: idsDeComunicados }, schoolId },
          include: {
            creator: { select: { name: true, role: true } },
            class: { select: { id: true, name: true } },
            student: { select: { class: { select: { id: true, name: true } } } },
          },
        }),
    idsDeAtividades.length === 0
      ? []
      : prisma.activity.findMany({
          where: { id: { in: idsDeAtividades }, schoolId },
          include: {
            teacher: { select: { user: { select: { name: true } } } },
            class: { select: { id: true, name: true } },
            subject: { select: { name: true } },
          },
        }),
  ])

  for (const a of comunicados) {
    const turma = a.audienceType === "CLASS" ? a.class : a.audienceType === "STUDENT" ? (a.student?.class ?? null) : null
    const post: Post = {
      origem: "comunicado",
      id: a.id,
      chave: chaveDoPost("comunicado", a.id),
      schoolId: a.schoolId,
      tipo: "COMUNICADO",
      titulo: a.title,
      texto: a.content,
      publicadoEm: a.publishedAt,
      autor: { nome: a.creator.name, papel: papelDoAutor(a.creator.role) },
      turma: turma ? { id: turma.id, nome: turma.name } : null,
      categoria: a.category,
      materia: null,
      data: null,
      pedeCiente: a.requiresConfirmation,
      permiteResposta: a.allowReplies,
      permiteReacoes: a.allowReactions,
      pedePresenca: a.requestsRsvp,
      prazo: a.requestsRsvp ? prazoDaPresenca({ rsvpDeadline: a.rsvpDeadline }) : null,
      ultimoLembreteEm: a.rsvpReminderSentAt,
      publico: { origem: "comunicado", audienceType: a.audienceType, classId: a.classId, studentId: a.studentId },
      criadoPor: a.createdById,
      registros: [],
      whatsapp: {
        audienceType: a.audienceType,
        classId: a.classId,
        studentId: a.studentId,
        categoria: a.category,
        permiteResposta: a.allowReplies,
      },
    }
    posts.set(post.chave, post)
  }

  // Os outros registros dos envios (eventos para várias turmas)
  const grupos = [...new Set(atividades.map((a) => a.groupId).filter((g): g is string => g !== null))]
  const registrosDosGrupos =
    grupos.length === 0
      ? []
      : await prisma.activity.findMany({
          where: { schoolId, groupId: { in: grupos } },
          select: { id: true, classId: true, groupId: true },
        })
  const porGrupo = new Map<string, Array<{ id: string; classId: string }>>()
  for (const r of registrosDosGrupos) {
    porGrupo.set(r.groupId!, [...(porGrupo.get(r.groupId!) ?? []), { id: r.id, classId: r.classId }])
  }

  for (const a of atividades) {
    const registros = a.groupId ? (porGrupo.get(a.groupId) ?? [{ id: a.id, classId: a.classId }]) : [{ id: a.id, classId: a.classId }]
    const id = menorId(registros.map((r) => r.id))
    const chave = chaveDoPost("atividade", id)
    if (posts.has(chave)) continue
    const tipo = tipoDaAtividade(a.type)
    const post: Post = {
      origem: "atividade",
      id,
      chave,
      schoolId: a.schoolId,
      tipo,
      titulo: a.title,
      texto: a.description,
      publicadoEm: a.sendToParents ? a.publishedAt : null,
      // Evento da secretaria não tem professor (nem autor gravado)
      autor: a.teacherId
        ? { nome: a.teacher?.user?.name ?? "Professor(a)", papel: "TEACHER" }
        : { nome: "Secretaria", papel: "SECRETARY" },
      // Evento para várias turmas: null (as telas mostram como evento da escola)
      turma: registros.length > 1 ? null : { id: a.class.id, nome: a.class.name },
      categoria: null,
      materia: a.subject?.name ?? null,
      data: tipo === "LICAO" || tipo === "EVENTO" ? a.dueDate : null,
      pedeCiente: false,
      permiteResposta: false,
      permiteReacoes: a.allowReactions,
      pedePresenca: a.requestsRsvp,
      prazo: a.requestsRsvp
        ? prazoDaPresenca({ rsvpDeadline: a.rsvpDeadline, tipoDaAtividade: a.type, dueDate: a.dueDate })
        : null,
      // Gravado em todos os registros do envio
      ultimoLembreteEm: a.rsvpReminderSentAt,
      publico: { origem: "atividade", turmas: [...new Set(registros.map((r) => r.classId))] },
      criadoPor: null,
      registros,
      whatsapp: { audienceType: "CLASS", classId: a.classId, studentId: null, categoria: a.type, permiteResposta: false },
    }
    posts.set(chave, post)
  }

  return posts
}

/** Um post publicado da escola, por qualquer id (atividade: qualquer registro do envio). 404 se não houver. */
export async function carregarPost(schoolId: string, origem: OrigemDoPost, id: string): Promise<Post> {
  const post = [...(await carregarPosts(schoolId, [{ origem, id }])).values()][0]
  if (!post?.publicadoEm) throw new ApiError(404, "Post não encontrado")
  return post
}

// ---------------------------------------------------------------------------
// Família (responsável)
// ---------------------------------------------------------------------------

export interface Filho {
  id: string
  nome: string
  classId: string | null
}

export interface Familia {
  userId: string
  schoolId: string
  filhos: Filho[]
}

const ordemDeNomes = new Intl.Collator("pt-BR", { sensitivity: "base" })

export async function carregarFamilia(userId: string, schoolId: string): Promise<Familia> {
  const parent = await prisma.parent.findFirst({
    where: { userId, schoolId },
    select: {
      studentParents: {
        select: { student: { select: { id: true, classId: true, schoolId: true, user: { select: { name: true } } } } },
      },
    },
  })
  const filhos = (parent?.studentParents ?? [])
    .map(({ student }) => student)
    .filter((s) => s.schoolId === schoolId)
    .map((s) => ({ id: s.id, nome: s.user.name, classId: s.classId }))
    .sort((a, b) => ordemDeNomes.compare(a.nome, b.nome))
  return { userId, schoolId, filhos }
}

export const turmasDaFamilia = (familia: Familia) =>
  [...new Set(familia.filhos.map((f) => f.classId).filter((c): c is string => c !== null))]

/**
 * O responsável vê o post? Comunicado: ele é destinatário na plataforma (como na Comunicação).
 * Atividade: é de uma turma de um filho e foi publicada para os pais (como na Agenda).
 */
export async function visivelParaFamilia(familia: Familia, post: Post): Promise<boolean> {
  if (!post.publicadoEm || post.schoolId !== familia.schoolId) return false
  if (post.origem === "atividade") {
    const turmas = new Set(turmasDaFamilia(familia))
    return post.registros.some((r) => turmas.has(r.classId))
  }
  const destinatario = await prisma.announcementRecipient.findFirst({
    where: { announcementId: post.id, userId: familia.userId, provider: "PLATFORM" },
    select: { id: true },
  })
  return destinatario !== null
}

/** O post que o responsável pode ver, ou 404 (sem dizer se o post existe). */
export async function postDaFamilia(familia: Familia, origem: OrigemDoPost, id: string): Promise<Post> {
  const post = await carregarPost(familia.schoolId, origem, id)
  if (!(await visivelParaFamilia(familia, post))) throw new ApiError(404, "Post não encontrado")
  return post
}

// ---------------------------------------------------------------------------
// Escola (equipe)
// ---------------------------------------------------------------------------

// Turmas que a pessoa da equipe acompanha: null = todas (admin e secretaria)
export interface Escopo {
  turmas: string[] | null
}

export interface Equipe {
  id: string
  schoolId: string
  role: string
}

export async function escopoDaEquipe(user: Equipe): Promise<Escopo> {
  if (user.role === "ADMIN" || user.role === "SECRETARY") return { turmas: null }
  const teacher = await prisma.teacher.findFirst({ where: { userId: user.id, schoolId: user.schoolId }, select: { id: true } })
  if (!teacher) return { turmas: [] }
  const vinculos = await prisma.classTeacher.findMany({
    where: { teacherId: teacher.id, schoolId: user.schoolId },
    select: { classId: true },
  })
  return { turmas: [...new Set(vinculos.map((v) => v.classId))] }
}

/**
 * A equipe pode acompanhar o post? Admin e secretaria: todos da escola. Professor: comunicados
 * para a escola toda, para as turmas dele ou que ele publicou, e atividades das turmas dele.
 */
export function equipeVePost(user: Equipe, escopo: Escopo, post: Post): boolean {
  if (escopo.turmas === null) return true
  const turmas = new Set(escopo.turmas)
  if (post.origem === "atividade") return post.registros.some((r) => turmas.has(r.classId))
  const publico = post.publico as Extract<PublicoDoPost, { origem: "comunicado" }>
  return (
    post.criadoPor === user.id ||
    publico.audienceType === "ALL_SCHOOL" ||
    (publico.audienceType === "CLASS" && publico.classId !== null && turmas.has(publico.classId))
  )
}

/** O post que a equipe pode acompanhar: 404 se não existe na escola, 403 se é de turma que o professor não dá aula. */
export async function postDaEquipe(user: Equipe, origem: OrigemDoPost, id: string): Promise<{ post: Post; escopo: Escopo }> {
  const [post, escopo] = await Promise.all([carregarPost(user.schoolId, origem, id), escopoDaEquipe(user)])
  if (!equipeVePost(user, escopo, post)) throw new ApiError(403, "Você não dá aula para as turmas deste post")
  return { post, escopo }
}
