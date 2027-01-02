// Contrato do feed da escola (E7): o que a API devolve e o que as telas usam.
// O back-end (src/lib/feed, src/app/api/feed) e as telas (pais e escola) seguem estes tipos.
// Mudou aqui, muda dos dois lados.

// ---------------------------------------------------------------------------
// Posts
// ---------------------------------------------------------------------------

// Um post do feed é um comunicado (Announcement) ou uma atividade (Activity).
// LICAO, RECADO e EVENTO são as atividades de tipo HOMEWORK, NOTE e EVENT.
export type TipoDoPost = "COMUNICADO" | "LICAO" | "RECADO" | "EVENTO"

// De qual tabela o post vem. É o que vai na URL: /api/feed/comunicado/<id>, /api/feed/atividade/<id>.
export type OrigemDoPost = "comunicado" | "atividade"

export const origemDoTipo = (tipo: TipoDoPost): OrigemDoPost => (tipo === "COMUNICADO" ? "comunicado" : "atividade")

// Chave única de um post no feed: "comunicado:<id>" ou "atividade:<id>".
export const chaveDoPost = (origem: OrigemDoPost, id: string) => `${origem}:${id}`

// Reações: uma por responsável em cada post, que ele pode trocar ou tirar.
export const REACOES = {
  CORACAO: "❤️",
  PALMAS: "👏",
  RISO: "😂",
  UAU: "😮",
  OBRIGADO: "🙏",
} as const
export type Reacao = keyof typeof REACOES

export type RespostaDePresenca = "VOU" | "NAO_VOU"

export interface ReacoesDoPost {
  permitidas: boolean
  total: number
  contagem: Partial<Record<Reacao, number>>
  // A reação de quem está vendo (null = não reagiu). Na visão da escola é sempre null.
  minha: Reacao | null
}

// Confirmação de presença: uma resposta por aluno, que o responsável muda até o prazo.
export interface PresencaDoPost {
  // Até quando dá para responder (ISO). Sem prazo próprio, vale a data do evento.
  prazo: string | null
  encerrada: boolean
  // Um item por filho de quem está vendo que é destinatário do post.
  respostas: Array<{
    studentId: string
    aluno: string
    resposta: RespostaDePresenca | null
    // Quantas pessoas vão, contando o aluno. 0 quando a resposta é NAO_VOU ou não há resposta.
    pessoas: number
  }>
}

export interface ItemDoFeed {
  chave: string
  origem: OrigemDoPost
  tipo: TipoDoPost
  id: string
  titulo: string
  // Texto do comunicado ou descrição da atividade, como foi escrito (texto puro, com quebras de linha).
  texto: string
  publicadoEm: string
  autor: {
    nome: string
    papel: "ADMIN" | "SECRETARY" | "TEACHER"
  }
  // null = post para a escola toda.
  turma: { id: string; nome: string } | null
  // Filhos de quem está vendo a quem o post se refere. Na visão da escola, vazio.
  filhos: Array<{ id: string; nome: string }>
  // Comunicado: categoria (COMUNICADOS, AVISOS, BOLETOS, ATRASO_BOLETOS). Atividade: null.
  categoria: string | null
  // Atividade: nome da matéria, quando houver.
  materia: string | null
  // LICAO: data de entrega. EVENTO: data do evento. Outros: null.
  data: string | null
  lido: boolean
  // Comunicado que pede "ciente" (requiresConfirmation) e quando o responsável confirmou.
  pedeCiente: boolean
  cienteEm: string | null
  // Comunicado que aceita resposta (allowReplies): a resposta abre uma conversa privada com a escola.
  permiteResposta: boolean
  reacoes: ReacoesDoPost
  // null = o post não pede confirmação de presença.
  presenca: PresencaDoPost | null
}

export interface PaginaDoFeed {
  itens: ItemDoFeed[]
  // Passar em ?cursor= para a página seguinte. null = acabou.
  proximoCursor: string | null
}

// ---------------------------------------------------------------------------
// "Precisa de você": o bloco no topo do feed do responsável
// ---------------------------------------------------------------------------

export interface ResumoDoPost {
  chave: string
  origem: OrigemDoPost
  tipo: TipoDoPost
  id: string
  titulo: string
  filhos: string[]
  // Data que importa para a pendência (entrega, evento, prazo), ou null.
  quando: string | null
}

export interface PrecisaDeVoce {
  cientesPendentes: ResumoDoPost[]
  presencasPendentes: ResumoDoPost[]
  licoesParaAmanha: ResumoDoPost[]
  eventosDeHoje: ResumoDoPost[]
  autorizacoesPendentes: Array<{ id: string; titulo: string; aluno: string }>
  total: number
}

// ---------------------------------------------------------------------------
// Visão da escola
// ---------------------------------------------------------------------------

// Opções de interação escolhidas ao publicar um comunicado ou uma atividade.
export interface OpcoesDeInteracao {
  permiteReacoes: boolean
  pedePresenca: boolean
  // ISO. Vazio = vale a data do evento (atividade) ou não tem prazo (comunicado).
  prazoDaPresenca?: string | null
}

export interface ResumoDePresenca {
  prazo: string | null
  // Último lembrete pelo WhatsApp (ISO) e quando o próximo pode sair: um por post a cada 24 horas.
  // proximoLembreteEm null = pode enviar agora (nunca saiu ou já passaram 24 horas).
  ultimoLembreteEm: string | null
  proximoLembreteEm: string | null
  totais: { vao: number; naoVao: number; semResposta: number; pessoas: number }
  porTurma: Array<{ turmaId: string; turma: string; vao: number; naoVao: number; semResposta: number; pessoas: number }>
  alunos: Array<{
    studentId: string
    aluno: string
    turma: string
    resposta: RespostaDePresenca | null
    pessoas: number
    respondidoPor: string | null
    respondidoEm: string | null
  }>
}

// GET /api/feed/<origem>/<id>/interacoes: quem reagiu e quem confirmou. Só a escola vê.
export interface InteracoesDoPost {
  reacoes: {
    total: number
    contagem: Partial<Record<Reacao, number>>
    pessoas: Array<{ nome: string; reacao: Reacao; em: string }>
  }
  presenca: ResumoDePresenca | null
}

// O post no feed da turma, como a escola acompanha.
export interface ItemDoFeedDaEscola extends ItemDoFeed {
  resumo: {
    destinatarios: number
    leram: number
    reacoes: number
    presenca: ResumoDePresenca["totais"] | null
  }
}

// POST /api/feed/<origem>/<id>/lembrete-presenca: quantas mensagens entraram na fila e, quando
// nenhuma entrou, por quê (a tela explica em palavras simples).
export type MotivoSemLembrete =
  | "SEM_PENDENTES" // todos os alunos do post já têm resposta
  | "ESCOLA_EM_IMPLANTACAO" // a escola ainda não enviou os convites: nenhum WhatsApp sai
  | "ENVIO_INATIVO" // a fila do WhatsApp não está configurada (desenvolvimento e testes)
  | "SEM_CELULAR" // os responsáveis que faltam não têm celular cadastrado
  | "JA_EM_ENVIO" // as mensagens desses responsáveis ainda estão saindo
  | "FALHA_NO_ENVIO" // a fila recusou as mensagens; dá para tentar de novo

export interface ResultadoDoLembrete {
  enviados: number
  // null quando alguma mensagem entrou na fila
  motivo: MotivoSemLembrete | null
}

export interface PaginaDoFeedDaEscola {
  itens: ItemDoFeedDaEscola[]
  proximoCursor: string | null
}

// ---------------------------------------------------------------------------
// Rotas (respondem com os dados direto, pelo success() de @/lib/api; erros pelo handleApiError)
// ---------------------------------------------------------------------------
//
// Responsável (PARENT):
//   GET    /api/feed?cursor=&limite=20&filho=<studentId>        -> PaginaDoFeed
//   GET    /api/feed/precisa-de-voce                            -> PrecisaDeVoce
//   GET    /api/feed/<origem>/<id>                              -> ItemDoFeed (link do WhatsApp abre o post)
//   POST   /api/feed/<origem>/<id>/lido                         -> { lido: true }
//   POST   /api/feed/comunicado/<id>/ciente                     -> { cienteEm: string }
//   PUT    /api/feed/<origem>/<id>/reacao   { reacao: Reacao }  -> ReacoesDoPost
//   DELETE /api/feed/<origem>/<id>/reacao                       -> ReacoesDoPost
//   PUT    /api/feed/<origem>/<id>/presenca { studentId, resposta, pessoas } -> PresencaDoPost
//
// Escola (ADMIN e SECRETARY da escola; TEACHER só nas turmas dele):
//   GET    /api/feed/escola?turma=<classId>&cursor=&limite=20   -> PaginaDoFeedDaEscola
//   GET    /api/feed/<origem>/<id>/interacoes                   -> InteracoesDoPost
//   GET    /api/feed/<origem>/<id>/presenca.csv                 -> text/csv (lista de confirmados)
//   POST   /api/feed/<origem>/<id>/lembrete-presenca            -> ResultadoDoLembrete
//
// Criar e editar comunicados e atividades aceita também OpcoesDeInteracao
// (campos permiteReacoes, pedePresenca, prazoDaPresenca no corpo de sempre).
