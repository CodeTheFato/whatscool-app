// O feed do responsável: a linha do tempo (comunicados e atividades), o "Precisa de você", a
// leitura, o ciente, as reações e a confirmação de presença. Regras em docs/domain/feed.md.
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { AnnouncementService } from "@/lib/services/announcement.service"
import { ActivityService } from "@/lib/services/activity.service"
import {
  carregarFamilia,
  carregarPosts,
  postDaFamilia,
  turmasDaFamilia,
  type ChaveDoPost,
  type Familia,
  type Post,
} from "./posts"
import { paginaDoResponsavel } from "./pagina"
import {
  colunaDoPost,
  filhosDoPost,
  itensDaFamilia,
  presencaParaFamilia,
  reacoesParaFamilia,
  respostasDaFamilia,
} from "./montagem"
import {
  dentroDaFaixa,
  faixaDoDia,
  lerLimite,
  decodificarCursor,
  mensagemDePrazoEncerrado,
  normalizarRespostaDePresenca,
  presencaEncerrada,
  reacaoValida,
  respostaParaOBanco,
} from "./regras"
import type {
  ItemDoFeed,
  OrigemDoPost,
  PaginaDoFeed,
  PrecisaDeVoce,
  PresencaDoPost,
  ReacoesDoPost,
  ResumoDoPost,
} from "./tipos"

interface Responsavel {
  id: string
  schoolId: string
}

async function familiaDe(user: Responsavel): Promise<Familia> {
  return carregarFamilia(user.id, user.schoolId)
}

export const FeedDoResponsavel = {
  async pagina(user: Responsavel, consulta: { cursor?: string | null; limite?: string | null; filho?: string | null }): Promise<PaginaDoFeed> {
    const cursor = consulta.cursor ? decodificarCursor(consulta.cursor) : null
    if (consulta.cursor && !cursor) throw new ApiError(400, "Cursor inválido")
    const familia = await familiaDe(user)

    let filho: Familia["filhos"][number] | null = null
    if (consulta.filho) {
      filho = familia.filhos.find((f) => f.id === consulta.filho) ?? null
      if (!filho) throw new ApiError(403, "Você não é responsável por este aluno")
    }

    const { chaves, proximoCursor } = await paginaDoResponsavel({
      userId: user.id,
      schoolId: user.schoolId,
      turmas: turmasDaFamilia(familia),
      filho,
      cursor,
      limite: lerLimite(consulta.limite),
    })
    const posts = await carregarPosts(user.schoolId, chaves)
    const ordenados = chaves.map((c) => posts.get(`${c.origem}:${c.id}`)).filter((p): p is Post => Boolean(p))
    return { itens: await itensDaFamilia(familia, ordenados), proximoCursor }
  },

  async item(user: Responsavel, origem: OrigemDoPost, id: string): Promise<ItemDoFeed> {
    const familia = await familiaDe(user)
    const post = await postDaFamilia(familia, origem, id)
    const [item] = await itensDaFamilia(familia, [post])
    return item
  },

  async marcarLido(user: Responsavel, origem: OrigemDoPost, id: string): Promise<{ lido: true }> {
    const familia = await familiaDe(user)
    const post = await postDaFamilia(familia, origem, id)
    if (post.origem === "comunicado") {
      await AnnouncementService.markRead(user.id, post.id)
      return { lido: true }
    }
    // Evento para várias turmas: marca pelo registro onde o responsável é destinatário
    const linha = await prisma.activityRecipient.findFirst({
      where: { userId: user.id, provider: "PLATFORM", activityId: { in: post.registros.map((r) => r.id) } },
      select: { activityId: true },
    })
    if (linha) {
      await ActivityService.markRead(linha.activityId, user.id)
      return { lido: true }
    }
    // Responsável que chegou depois da publicação vê a atividade da turma (como na Agenda), mas
    // ainda não tem a linha da plataforma: ela nasce lida.
    const turmas = new Set(turmasDaFamilia(familia))
    const registro = post.registros.find((r) => turmas.has(r.classId))!
    try {
      await prisma.activityRecipient.create({
        data: { activityId: registro.id, userId: user.id, provider: "PLATFORM", status: "READ", readAt: new Date() },
      })
    } catch (erro) {
      // Dois pedidos ao mesmo tempo: o outro já criou
      if (!(erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002")) throw erro
    }
    return { lido: true }
  },

  async ciente(user: Responsavel, origem: OrigemDoPost, id: string): Promise<{ cienteEm: string }> {
    if (origem !== "comunicado") throw new ApiError(400, "Só comunicados pedem ciente")
    const familia = await familiaDe(user)
    const post = await postDaFamilia(familia, origem, id)
    await AnnouncementService.confirm(user.id, post.id)
    const linha = await prisma.announcementRecipient.findFirst({
      where: { announcementId: post.id, userId: user.id, provider: "PLATFORM" },
      select: { confirmedAt: true },
    })
    return { cienteEm: (linha?.confirmedAt ?? new Date()).toISOString() }
  },

  async reagir(user: Responsavel, origem: OrigemDoPost, id: string, corpo: unknown): Promise<ReacoesDoPost> {
    const reacao = (corpo && typeof corpo === "object" ? (corpo as { reacao?: unknown }).reacao : undefined)
    if (!reacaoValida(reacao)) throw new ApiError(400, "Reação inválida")
    const familia = await familiaDe(user)
    const post = await postDaFamilia(familia, origem, id)
    if (!post.permiteReacoes) throw new ApiError(400, "Este post não aceita reações")

    const onde = post.origem === "comunicado"
      ? { announcementId_userId: { announcementId: post.id, userId: user.id } }
      : { activityId_userId: { activityId: post.id, userId: user.id } }
    const gravar = () =>
      prisma.postReaction.upsert({
        where: onde,
        create: { schoolId: post.schoolId, userId: user.id, reaction: reacao, ...colunaDoPost(post) },
        update: { reaction: reacao },
      })
    try {
      await gravar()
    } catch (erro) {
      // Dois toques ao mesmo tempo: o segundo encontra a reação do primeiro e troca
      if (!(erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002")) throw erro
      await gravar()
    }
    return (await reacoesParaFamilia(user.id, [post])).get(post.chave)!
  },

  async tirarReacao(user: Responsavel, origem: OrigemDoPost, id: string): Promise<ReacoesDoPost> {
    const familia = await familiaDe(user)
    const post = await postDaFamilia(familia, origem, id)
    await prisma.postReaction.deleteMany({ where: { userId: user.id, ...colunaDoPost(post) } })
    return (await reacoesParaFamilia(user.id, [post])).get(post.chave)!
  },

  async responderPresenca(user: Responsavel, origem: OrigemDoPost, id: string, corpo: unknown): Promise<PresencaDoPost> {
    const resposta = normalizarRespostaDePresenca(corpo)
    if ("erro" in resposta) throw new ApiError(400, resposta.erro)
    const familia = await familiaDe(user)
    const post = await postDaFamilia(familia, origem, id)
    if (!post.pedePresenca) throw new ApiError(400, "Este post não pede confirmação de presença")

    if (!familia.filhos.some((f) => f.id === resposta.studentId)) {
      throw new ApiError(403, "Você não é responsável por este aluno")
    }
    if (!filhosDoPost(familia, post).some((f) => f.id === resposta.studentId)) {
      throw new ApiError(403, "Este aluno não é destinatário deste post")
    }
    if (presencaEncerrada(post.prazo, new Date())) throw new ApiError(409, mensagemDePrazoEncerrado(post.prazo!))

    const onde = post.origem === "comunicado"
      ? { announcementId_studentId: { announcementId: post.id, studentId: resposta.studentId } }
      : { activityId_studentId: { activityId: post.id, studentId: resposta.studentId } }
    const dados = { respondedById: user.id, response: respostaParaOBanco(resposta.resposta), guests: resposta.pessoas }
    const gravar = () =>
      prisma.eventRsvp.upsert({
        where: onde,
        create: { schoolId: post.schoolId, studentId: resposta.studentId, ...colunaDoPost(post), ...dados },
        update: dados,
      })
    try {
      await gravar()
    } catch (erro) {
      // Pai e mãe respondendo ao mesmo tempo: vale a última resposta
      if (!(erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002")) throw erro
      await gravar()
    }

    const respostas = await respostasDaFamilia(familia, [post])
    return presencaParaFamilia(familia, post, respostas.get(post.chave) ?? [])!
  },

  async precisaDeVoce(user: Responsavel, agora = new Date()): Promise<PrecisaDeVoce> {
    const familia = await familiaDe(user)
    const turmas = turmasDaFamilia(familia)
    const hoje = faixaDoDia(agora, 0)
    const amanha = faixaDoDia(agora, 1)
    const filhosIds = familia.filhos.map((f) => f.id)

    const [cientes, comunicadosComPresenca, atividades, autorizacoes] = await Promise.all([
      prisma.announcementRecipient.findMany({
        where: {
          userId: user.id,
          provider: "PLATFORM",
          confirmedAt: null,
          announcement: { schoolId: user.schoolId, requiresConfirmation: true, publishedAt: { not: null } },
        },
        select: { announcementId: true },
      }),
      prisma.announcementRecipient.findMany({
        where: {
          userId: user.id,
          provider: "PLATFORM",
          announcement: {
            schoolId: user.schoolId,
            publishedAt: { not: null },
            requestsRsvp: true,
            OR: [{ rsvpDeadline: null }, { rsvpDeadline: { gt: agora } }],
          },
        },
        select: { announcementId: true },
      }),
      turmas.length === 0
        ? []
        : prisma.activity.findMany({
            where: {
              schoolId: user.schoolId,
              classId: { in: turmas },
              sendToParents: true,
              publishedAt: { not: null },
              OR: [
                { type: "HOMEWORK", dueDate: { gte: amanha.inicio, lt: amanha.fim } },
                { type: "EVENT", dueDate: { gte: hoje.inicio, lt: hoje.fim } },
                {
                  requestsRsvp: true,
                  OR: [
                    { rsvpDeadline: { gt: agora } },
                    { rsvpDeadline: null, type: { not: "EVENT" } },
                    { rsvpDeadline: null, dueDate: null },
                    // Sem prazo próprio, a presença do evento vale até o fim do dia dele (Brasília)
                    { rsvpDeadline: null, dueDate: { gte: hoje.inicio } },
                  ],
                },
              ],
            },
            select: { id: true },
          }),
      filhosIds.length === 0
        ? []
        : prisma.authorization.findMany({
            where: { schoolId: user.schoolId, studentId: { in: filhosIds }, status: "PENDING" },
            select: { id: true, title: true, student: { select: { user: { select: { name: true } } } } },
            orderBy: { requestedAt: "desc" },
          }),
    ])

    const chaves: ChaveDoPost[] = [
      ...cientes.map((c) => ({ origem: "comunicado" as const, id: c.announcementId })),
      ...comunicadosComPresenca.map((c) => ({ origem: "comunicado" as const, id: c.announcementId })),
      ...atividades.map((a) => ({ origem: "atividade" as const, id: a.id })),
    ]
    const posts = [...(await carregarPosts(user.schoolId, chaves)).values()]
      .filter((p) => p.publicadoEm !== null)
      .sort((a, b) => b.publicadoEm!.getTime() - a.publicadoEm!.getTime() || (a.chave < b.chave ? 1 : -1))
    const respostas = await respostasDaFamilia(familia, posts)

    const resumo = (post: Post, filhos: string[], quando: Date | null): ResumoDoPost => ({
      chave: post.chave,
      origem: post.origem,
      tipo: post.tipo,
      id: post.id,
      titulo: post.titulo,
      filhos,
      quando: quando?.toISOString() ?? null,
    })
    const nomes = (post: Post) => filhosDoPost(familia, post).map((f) => f.nome)
    const idsDeCientes = new Set(cientes.map((c) => c.announcementId))

    const cientesPendentes = posts
      .filter((p) => p.origem === "comunicado" && idsDeCientes.has(p.id))
      .map((p) => resumo(p, nomes(p), null))

    const presencasPendentes = posts
      .filter((p) => p.pedePresenca && !presencaEncerrada(p.prazo, agora))
      .flatMap((p) => {
        const responderam = new Set((respostas.get(p.chave) ?? []).map((r) => r.studentId))
        const faltam = filhosDoPost(familia, p).filter((f) => !responderam.has(f.id))
        return faltam.length > 0 ? [resumo(p, faltam.map((f) => f.nome), p.prazo ?? p.data)] : []
      })

    const licoesParaAmanha = posts
      .filter((p) => p.tipo === "LICAO" && dentroDaFaixa(p.data, amanha))
      .sort((a, b) => a.data!.getTime() - b.data!.getTime())
      .map((p) => resumo(p, nomes(p), p.data))

    const eventosDeHoje = posts
      .filter((p) => p.tipo === "EVENTO" && dentroDaFaixa(p.data, hoje))
      .sort((a, b) => a.data!.getTime() - b.data!.getTime())
      .map((p) => resumo(p, nomes(p), p.data))

    const autorizacoesPendentes = autorizacoes.map((a) => ({ id: a.id, titulo: a.title, aluno: a.student.user.name }))

    return {
      cientesPendentes,
      presencasPendentes,
      licoesParaAmanha,
      eventosDeHoje,
      autorizacoesPendentes,
      total:
        cientesPendentes.length +
        presencasPendentes.length +
        licoesParaAmanha.length +
        eventosDeHoje.length +
        autorizacoesPendentes.length,
    }
  },
}
