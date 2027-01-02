// O feed do lado da escola: os posts de cada turma com o resumo (quem recebeu, leu, reagiu e
// confirmou presença), quem reagiu, a lista de presença (também em CSV) e o lembrete pelo
// WhatsApp para quem ainda não respondeu. Admin e secretaria veem a escola toda; o professor,
// só as turmas dele (e, nos posts para várias turmas, só as famílias delas).
import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { escolaImplantada } from "@/lib/acesso/implantacao"
import { recipientsWithPhone, sendWhatsappJobsBatch, type WhatsappJob } from "@/lib/aws/sqs"
import { carregarPost, carregarPosts, escopoDaEquipe, postDaEquipe, type Equipe, type Escopo, type Post } from "./posts"
import { paginaDaEscola } from "./pagina"
import { dadosDaEscola, itensDaEscola } from "./montagem"
import {
  INTERVALO_DO_LEMBRETE_MS,
  decodificarCursor,
  lembreteRecusado,
  lerLimite,
  mensagemDePrazoEncerrado,
  presencaEncerrada,
} from "./regras"
import { csvDaPresenca, nomeDoArquivo } from "./csv"
import type {
  InteracoesDoPost,
  ItemDoFeedDaEscola,
  MotivoSemLembrete,
  OrigemDoPost,
  PaginaDoFeedDaEscola,
  ResultadoDoLembrete,
  ResumoDePresenca,
} from "./tipos"

export const PREFIXO_DO_LEMBRETE = "Confirme a presença: "

function exigirPresenca(post: Post) {
  if (!post.pedePresenca) throw new ApiError(400, "Este post não pede confirmação de presença")
}

export const FeedDaEscola = {
  async pagina(user: Equipe, consulta: { turma?: string | null; cursor?: string | null; limite?: string | null }): Promise<PaginaDoFeedDaEscola> {
    const cursor = consulta.cursor ? decodificarCursor(consulta.cursor) : null
    if (consulta.cursor && !cursor) throw new ApiError(400, "Cursor inválido")
    const escopo = await escopoDaEquipe(user)

    const turma = consulta.turma || null
    if (turma) {
      const existe = await prisma.class.findFirst({ where: { id: turma, schoolId: user.schoolId }, select: { id: true } })
      if (!existe) throw new ApiError(404, "Turma não encontrada")
      if (escopo.turmas !== null && !escopo.turmas.includes(turma)) throw new ApiError(403, "Você não dá aula nesta turma")
    }

    const { chaves, proximoCursor } = await paginaDaEscola({
      userId: user.id,
      schoolId: user.schoolId,
      turmasDoProfessor: escopo.turmas,
      turma,
      cursor,
      limite: lerLimite(consulta.limite),
    })
    const posts = await carregarPosts(user.schoolId, chaves)
    const ordenados = chaves.map((c) => posts.get(`${c.origem}:${c.id}`)).filter((p): p is Post => Boolean(p))
    // Com turma, o resumo conta só as famílias dela
    const itens = await itensDaEscola(user.schoolId, ordenados, turma ? { turmas: [turma] } : escopo)
    return { itens, proximoCursor }
  },

  async item(user: Equipe, origem: OrigemDoPost, id: string): Promise<ItemDoFeedDaEscola> {
    const { post, escopo } = await postDaEquipe(user, origem, id)
    const [item] = await itensDaEscola(user.schoolId, [post], escopo)
    return item
  },

  async interacoes(user: Equipe, origem: OrigemDoPost, id: string): Promise<InteracoesDoPost> {
    const { post, escopo } = await postDaEquipe(user, origem, id)
    const dados = await dadosDaEscola(user.schoolId, [post], escopo)
    const reacoes = dados.reacoesDoPost(post)
    const contagem: InteracoesDoPost["reacoes"]["contagem"] = {}
    for (const r of reacoes) contagem[r.reaction] = (contagem[r.reaction] ?? 0) + 1
    return {
      reacoes: {
        total: reacoes.length,
        contagem,
        pessoas: reacoes.map((r) => ({ nome: r.user.name, reacao: r.reaction, em: r.updatedAt.toISOString() })),
      },
      presenca: dados.resumoDaPresenca(post),
    }
  },

  async presencaEmCsv(user: Equipe, origem: OrigemDoPost, id: string): Promise<{ arquivo: string; conteudo: string }> {
    const { post, escopo } = await postDaEquipe(user, origem, id)
    exigirPresenca(post)
    const dados = await dadosDaEscola(user.schoolId, [post], escopo)
    return { arquivo: nomeDoArquivo(post.titulo), conteudo: csvDaPresenca(dados.resumoDaPresenca(post) as ResumoDePresenca) }
  },

  /**
   * WhatsApp para os responsáveis dos alunos que ainda não responderam, pelo mesmo caminho dos
   * avisos (fila do SQS e lambda), com o título "Confirme a presença: <título>". Cada número
   * recebe uma mensagem. Quando nada sai ({ enviados: 0 }), `motivo` diz por quê.
   *
   * Um lembrete por post a cada 24 horas (409 antes disso). O post é reservado antes de enviar,
   * para dois cliques ao mesmo tempo não mandarem dois lembretes; se nenhuma mensagem entrou na
   * fila, a reserva é desfeita e o último lembrete continua o de antes.
   */
  async lembreteDePresenca(user: Equipe, origem: OrigemDoPost, id: string): Promise<ResultadoDoLembrete> {
    const { post, escopo } = await postDaEquipe(user, origem, id)
    exigirPresenca(post)
    const agora = new Date()
    if (presencaEncerrada(post.prazo, agora)) throw new ApiError(409, mensagemDePrazoEncerrado(post.prazo!))
    recusarLembreteRecente(post.ultimoLembreteEm, agora)

    // Atividade: todos os registros do envio levam a data do lembrete
    const registros = post.origem === "comunicado" ? [post.id] : post.registros.map((r) => r.id)
    const liberado = { OR: [{ rsvpReminderSentAt: null }, { rsvpReminderSentAt: { lte: new Date(agora.getTime() - INTERVALO_DO_LEMBRETE_MS) } }] }
    const reservados =
      post.origem === "comunicado"
        ? await prisma.announcement.updateMany({ where: { id: { in: registros }, ...liberado }, data: { rsvpReminderSentAt: agora } })
        : await prisma.activity.updateMany({ where: { id: { in: registros }, ...liberado }, data: { rsvpReminderSentAt: agora } })
    if (reservados.count === 0) {
      // Outro pedido reservou entre a leitura e agora
      const atual = await carregarPost(user.schoolId, post.origem, post.id)
      recusarLembreteRecente(atual.ultimoLembreteEm, agora)
      throw new ApiError(409, "Um lembrete está sendo enviado agora")
    }

    let resultado: ResultadoDoLembrete = { enviados: 0, motivo: "FALHA_NO_ENVIO" }
    try {
      resultado = await enfileirarLembrete(user, post, escopo)
    } finally {
      if (resultado.enviados === 0) {
        const anterior = { rsvpReminderSentAt: post.ultimoLembreteEm }
        const minhaReserva = { id: { in: registros }, rsvpReminderSentAt: agora }
        if (post.origem === "comunicado") await prisma.announcement.updateMany({ where: minhaReserva, data: anterior })
        else await prisma.activity.updateMany({ where: minhaReserva, data: anterior })
      }
    }
    return resultado
  },
}

/** 409 se o último lembrete do post saiu há menos de 24 horas. */
function recusarLembreteRecente(ultimo: Date | null, agora: Date) {
  const recusa = lembreteRecusado(ultimo, agora)
  if (recusa) throw new ApiError(409, recusa)
}

/**
 * Põe na fila o lembrete para os responsáveis que ainda não responderam e devolve quantas
 * mensagens entraram. O envio único da lambda reserva a linha WHATSAPP do destinatário no post:
 * para o lembrete sair, a linha volta para pendente (ou nasce, se o post não foi pelo WhatsApp), e
 * o painel de entregas passa a mostrar o lembrete. Uma linha reservada e ainda sem resultado (a
 * lambda está enviando) fica como está.
 */
async function enfileirarLembrete(user: Equipe, post: Post, escopo: Escopo): Promise<ResultadoDoLembrete> {
  const nada = (motivo: MotivoSemLembrete): ResultadoDoLembrete => ({ enviados: 0, motivo })
  const dados = await dadosDaEscola(user.schoolId, [post], escopo)
  const pendentes = dados.responsaveisSemResposta(post)
  if (pendentes.length === 0) return nada("SEM_PENDENTES")
  if (!(await escolaImplantada(user.schoolId))) return nada("ESCOLA_EM_IMPLANTACAO")

  const queueUrl = process.env.SQS_WHATSAPP_QUEUE_URL
  if (!queueUrl) {
    console.error(`[SQS] SQS_WHATSAPP_QUEUE_URL não configurada. Lembrete de presença não enviado. ${post.chave}`)
    return nada("ENVIO_INATIVO")
  }

  const usuarios = await prisma.user.findMany({ where: { id: { in: pendentes } }, select: { id: true, phone: true } })
  const telefones = new Map(usuarios.map((u) => [u.id, u.phone ?? null]))
  const candidatos = recipientsWithPhone(pendentes, telefones)
  if (candidatos.length === 0) return nada("SEM_CELULAR")

  const existentes =
    post.origem === "comunicado"
      ? await prisma.announcementRecipient.findMany({
          where: { announcementId: post.id, provider: "WHATSAPP", userId: { in: candidatos } },
          select: { userId: true, status: true, claimedAt: true, errorCode: true },
        })
      : await prisma.activityRecipient.findMany({
          where: { activityId: post.id, provider: "WHATSAPP", userId: { in: candidatos } },
          select: { userId: true, status: true, claimedAt: true, errorCode: true },
        })
  const enviando = new Set(
    existentes.filter((l) => l.status === "PENDING" && l.claimedAt !== null && l.errorCode === null).map((l) => l.userId),
  )
  const destinatarios = candidatos.filter((userId) => !enviando.has(userId))
  if (destinatarios.length === 0) return nada("JA_EM_ENVIO")
  const jaTemLinha = new Set(existentes.map((l) => l.userId))
  const novos = destinatarios.filter((userId) => !jaTemLinha.has(userId))
  const reabrir = destinatarios.filter((userId) => jaTemLinha.has(userId))
  const pendente = { status: "PENDING" as const, claimedAt: null, sentAt: null, providerMessageId: null, errorCode: null, errorMessage: null }

  await prisma.$transaction(async (tx) => {
    if (post.origem === "comunicado") {
      await tx.announcementRecipient.updateMany({
        where: { announcementId: post.id, provider: "WHATSAPP", userId: { in: reabrir } },
        data: { ...pendente, deliveredAt: null, readAt: null },
      })
      await tx.announcementRecipient.createMany({
        data: novos.map((userId) => ({ announcementId: post.id, userId, provider: "WHATSAPP" as const, status: "PENDING" as const })),
        skipDuplicates: true,
      })
    } else {
      await tx.activityRecipient.updateMany({
        where: { activityId: post.id, provider: "WHATSAPP", userId: { in: reabrir } },
        data: { ...pendente, readAt: null },
      })
      await tx.activityRecipient.createMany({
        data: novos.map((userId) => ({ activityId: post.id, userId, provider: "WHATSAPP" as const, status: "PENDING" as const })),
        skipDuplicates: true,
      })
    }
  })

  const escola = await prisma.school.findUnique({ where: { id: user.schoolId }, select: { name: true } })
  const criadoEm = new Date().toISOString()
  const jobs: WhatsappJob[] = destinatarios.map((recipientUserId) => ({
    version: 1,
    type: post.origem === "comunicado" ? "WHATSAPP_ANNOUNCEMENT" : "WHATSAPP_ACTIVITY",
    announcementId: post.id,
    schoolId: user.schoolId,
    schoolName: escola?.name ?? null,
    createdById: user.id,
    recipientUserId,
    recipientPhone: telefones.get(recipientUserId) ?? null,
    audienceType: post.whatsapp.audienceType,
    classId: post.whatsapp.classId,
    studentId: post.whatsapp.studentId,
    category: post.whatsapp.categoria,
    title: `${PREFIXO_DO_LEMBRETE}${post.titulo}`,
    content: post.texto,
    allowReplies: post.whatsapp.permiteResposta,
    notifyViaWhatsapp: true as const,
    createdAt: criadoEm,
  }))

  try {
    const resultado = await sendWhatsappJobsBatch(queueUrl, jobs)
    console.log(`[SQS] Lembrete de presença: ${resultado.success}/${resultado.total} na fila. ${post.chave}`)
    return resultado.success > 0 ? { enviados: resultado.success, motivo: null } : nada("FALHA_NO_ENVIO")
  } catch (err) {
    console.error(`[SQS] Falha ao publicar o lembrete de presença. ${post.chave}`, err)
    return nada("FALHA_NO_ENVIO")
  }
}
