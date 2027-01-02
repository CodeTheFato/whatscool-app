// Regras do feed da escola (docs/domain/feed.md) que não dependem do banco: cursor da paginação,
// prazo da confirmação de presença, dias no horário de Brasília, quem é destinatário de um post e
// o resumo das respostas. Funções puras, testadas em regras.test.ts.
import { inicioDoDia, hojeISO } from "@/lib/assistant/formato"
import { formatarData } from "@/lib/utils/datas"
import {
  REACOES,
  type OrigemDoPost,
  type Reacao,
  type RespostaDePresenca,
  type ResumoDePresenca,
  type TipoDoPost,
} from "./tipos"

export const FUSO_DO_FEED = "America/Sao_Paulo"

// ---------------------------------------------------------------------------
// Paginação
// ---------------------------------------------------------------------------

export const LIMITE_PADRAO = 20
export const LIMITE_MAXIMO = 50

/** ?limite= da URL: 20 sem valor ou com valor inválido, entre 1 e 50. */
export function lerLimite(valor: string | null | undefined): number {
  const numero = Number.parseInt(valor ?? "", 10)
  if (!Number.isFinite(numero)) return LIMITE_PADRAO
  return Math.min(Math.max(numero, 1), LIMITE_MAXIMO)
}

// O cursor aponta para o último item da página: a próxima começa logo depois dele, na ordem
// publicadoEm desc e, no empate, chave desc. Opaco para as telas (base64url de um JSON).
export interface Cursor {
  publicadoEm: string
  chave: string
}

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const CHAVE = /^(comunicado|atividade):[\w-]{1,100}$/

export function codificarCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify({ t: cursor.publicadoEm, c: cursor.chave }), "utf8").toString("base64url")
}

/** null quando o cursor não foi gerado por codificarCursor (a rota responde 400). */
export function decodificarCursor(valor: string): Cursor | null {
  try {
    const dados: unknown = JSON.parse(Buffer.from(valor, "base64url").toString("utf8"))
    if (!dados || typeof dados !== "object") return null
    const { t, c } = dados as { t?: unknown; c?: unknown }
    if (typeof t !== "string" || typeof c !== "string") return null
    if (!ISO_UTC.test(t) || Number.isNaN(Date.parse(t)) || !CHAVE.test(c)) return null
    return { publicadoEm: t, chave: c }
  } catch {
    return null
  }
}

/** Separa "comunicado:<id>" em origem e id. */
export function lerChave(chave: string): { origem: OrigemDoPost; id: string } | null {
  if (!CHAVE.test(chave)) return null
  const [origem, id] = chave.split(":") as [OrigemDoPost, string]
  return { origem, id }
}

export function lerOrigem(valor: string): OrigemDoPost | null {
  return valor === "comunicado" || valor === "atividade" ? valor : null
}

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

type TipoDeAtividade = "HOMEWORK" | "NOTE" | "EVENT"

export function tipoDaAtividade(tipo: TipoDeAtividade): TipoDoPost {
  if (tipo === "HOMEWORK") return "LICAO"
  if (tipo === "EVENT") return "EVENTO"
  return "RECADO"
}

export function reacaoValida(valor: unknown): valor is Reacao {
  return typeof valor === "string" && Object.prototype.hasOwnProperty.call(REACOES, valor)
}

export const respostaDoBanco = (resposta: "ATTENDING" | "NOT_ATTENDING"): RespostaDePresenca =>
  resposta === "ATTENDING" ? "VOU" : "NAO_VOU"

export const respostaParaOBanco = (resposta: RespostaDePresenca): "ATTENDING" | "NOT_ATTENDING" =>
  resposta === "VOU" ? "ATTENDING" : "NOT_ATTENDING"

// ---------------------------------------------------------------------------
// Dias no horário de Brasília
// ---------------------------------------------------------------------------

/** O dia (AAAA-MM-DD) do instante no horário de Brasília. */
export function diaEmSaoPaulo(instante: Date): string {
  return hojeISO(FUSO_DO_FEED, instante)
}

/** Soma dias a um AAAA-MM-DD, sem depender do fuso da máquina. */
export function somarDias(dia: string, dias: number): string {
  const [ano, mes, d] = dia.split("-").map(Number)
  return new Date(Date.UTC(ano, mes - 1, d + dias)).toISOString().slice(0, 10)
}

/**
 * O dia de hoje (deslocamento 0), amanhã (1) etc. no horário de Brasília, como intervalo
 * [inicio, fim): fim é a meia-noite do dia seguinte.
 */
export function faixaDoDia(agora: Date, deslocamento: number): { inicio: Date; fim: Date } {
  const dia = somarDias(diaEmSaoPaulo(agora), deslocamento)
  return { inicio: inicioDoDia(dia, FUSO_DO_FEED), fim: inicioDoDia(somarDias(dia, 1), FUSO_DO_FEED) }
}

/** Último instante (23:59:59.999) do dia AAAA-MM-DD no horário de Brasília. */
export function fimDoDiaEmSaoPaulo(dia: string): Date {
  return new Date(inicioDoDia(somarDias(dia, 1), FUSO_DO_FEED).getTime() - 1)
}

export function dentroDaFaixa(instante: Date | null, faixa: { inicio: Date; fim: Date }): boolean {
  return instante !== null && instante >= faixa.inicio && instante < faixa.fim
}

// ---------------------------------------------------------------------------
// Confirmação de presença
// ---------------------------------------------------------------------------

export const PESSOAS_MAXIMO = 10

/**
 * Até quando dá para responder: o prazo do post ou, num evento sem prazo próprio, o dia do evento
 * inteiro (até 23:59:59 daquele dia em Brasília, não a véspera).
 */
export function prazoDaPresenca(post: {
  rsvpDeadline: Date | null
  tipoDaAtividade?: TipoDeAtividade | null
  dueDate?: Date | null
}): Date | null {
  if (post.rsvpDeadline) return post.rsvpDeadline
  if (post.tipoDaAtividade === "EVENT" && post.dueDate) return fimDoDiaEmSaoPaulo(diaEmSaoPaulo(post.dueDate))
  return null
}

/** Encerrada depois do prazo (no instante do prazo ainda dá para responder). Sem prazo, nunca encerra. */
export function presencaEncerrada(prazo: Date | null, agora: Date): boolean {
  return prazo !== null && agora.getTime() > prazo.getTime()
}

const horario = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO_DO_FEED, hour: "2-digit", minute: "2-digit" })

/** "O prazo para confirmar a presença terminou em 10/01/2027 às 18:00" (horário de Brasília) */
export const mensagemDePrazoEncerrado = (prazo: Date) =>
  `O prazo para confirmar a presença terminou em ${formatarData(prazo)} às ${horario.format(prazo)}`

const SO_DATA = /^\d{4}-\d{2}-\d{2}$/

/**
 * prazoDaPresenca enviado ao publicar. Vazio = sem prazo próprio. Só a data (AAAA-MM-DD) vale até
 * o fim daquele dia no horário de Brasília; data e hora (ISO) valem como vieram.
 */
export function lerPrazoDaPresenca(valor: unknown, agora: Date): { prazo: Date | null } | { erro: string } {
  if (valor === undefined || valor === null || (typeof valor === "string" && !valor.trim())) return { prazo: null }
  if (typeof valor !== "string") return { erro: "Prazo da presença inválido" }
  const texto = valor.trim()
  const prazo = SO_DATA.test(texto) ? fimDoDiaEmSaoPaulo(texto) : new Date(texto)
  if (Number.isNaN(prazo.getTime())) return { erro: "Prazo da presença inválido" }
  if (prazo.getTime() <= agora.getTime()) return { erro: "O prazo da presença já passou" }
  return { prazo }
}

// ---------------------------------------------------------------------------
// Lembrete de presença: um por post a cada 24 horas
// ---------------------------------------------------------------------------

export const INTERVALO_DO_LEMBRETE_MS = 24 * 60 * 60 * 1000

/** Quando o próximo lembrete pode sair, ou null se já pode (nunca saiu ou já passaram 24 horas). */
export function proximoLembrete(ultimo: Date | null, agora: Date): Date | null {
  if (!ultimo) return null
  const proximo = new Date(ultimo.getTime() + INTERVALO_DO_LEMBRETE_MS)
  return proximo.getTime() > agora.getTime() ? proximo : null
}

const diaEHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_FEED,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
})

/** "10/01 às 18:00" no horário de Brasília */
export function diaEHoraEmSaoPaulo(instante: Date): string {
  const partes = Object.fromEntries(diaEHora.formatToParts(instante).map((p) => [p.type, p.value]))
  return `${partes.day}/${partes.month} às ${partes.hour}:${partes.minute}`
}

export const mensagemDeLembreteRecente = (ultimo: Date, proximo: Date) =>
  `Um lembrete já foi enviado em ${diaEHoraEmSaoPaulo(ultimo)}. O próximo pode sair a partir de ${diaEHoraEmSaoPaulo(proximo)}.`

/** Mensagem do 409 se o último lembrete saiu há menos de 24 horas; null se pode enviar. */
export function lembreteRecusado(ultimo: Date | null, agora: Date): string | null {
  const proximo = proximoLembrete(ultimo, agora)
  return ultimo && proximo ? mensagemDeLembreteRecente(ultimo, proximo) : null
}

export interface RespostaNormalizada {
  studentId: string
  resposta: RespostaDePresenca
  pessoas: number
}

/** Corpo do PUT de presença. VOU pede de 1 a 10 pessoas (contando o aluno); NAO_VOU grava 0. */
export function normalizarRespostaDePresenca(corpo: unknown): RespostaNormalizada | { erro: string } {
  const { studentId, resposta, pessoas } = (corpo && typeof corpo === "object" ? corpo : {}) as Record<string, unknown>
  if (typeof studentId !== "string" || !studentId.trim()) return { erro: "Informe o aluno" }
  if (resposta !== "VOU" && resposta !== "NAO_VOU") return { erro: "A resposta deve ser VOU ou NAO_VOU" }
  if (resposta === "NAO_VOU") return { studentId, resposta, pessoas: 0 }
  if (typeof pessoas !== "number" || !Number.isInteger(pessoas) || pessoas < 1 || pessoas > PESSOAS_MAXIMO) {
    return { erro: `Informe quantas pessoas vão, contando o aluno: de 1 a ${PESSOAS_MAXIMO}` }
  }
  return { studentId, resposta, pessoas }
}

// ---------------------------------------------------------------------------
// Destinatários
// ---------------------------------------------------------------------------

// Quem recebe o post. Comunicado: o público escolhido ao publicar. Atividade: as turmas dos
// registros do envio (o evento para várias turmas tem um registro por turma).
export type PublicoDoPost =
  | { origem: "comunicado"; audienceType: string; classId: string | null; studentId: string | null }
  | { origem: "atividade"; turmas: string[] }

export interface AlunoComTurma {
  id: string
  classId: string | null
}

/**
 * Os alunos da lista que o post alcança. Para o responsável, a lista são os filhos dele; para a
 * escola, os alunos ativos (no comunicado, só os que têm um responsável entre os destinatários).
 */
export function alunosDoPost<T extends AlunoComTurma>(publico: PublicoDoPost, alunos: T[]): T[] {
  if (publico.origem === "atividade") {
    const turmas = new Set(publico.turmas)
    return alunos.filter((a) => a.classId !== null && turmas.has(a.classId))
  }
  switch (publico.audienceType) {
    case "ALL_SCHOOL":
      return alunos
    case "CLASS":
      return alunos.filter((a) => a.classId !== null && a.classId === publico.classId)
    case "STUDENT":
      return alunos.filter((a) => a.id === publico.studentId)
    default:
      return []
  }
}

// ---------------------------------------------------------------------------
// Resumo das respostas (visão da escola)
// ---------------------------------------------------------------------------

export interface AlunoDestinatario {
  studentId: string
  aluno: string
  turmaId: string | null
  turma: string
}

export interface RespostaGravada extends AlunoDestinatario {
  resposta: RespostaDePresenca
  pessoas: number
  respondidoPor: string
  respondidoEm: Date
}

export const SEM_TURMA = "Sem turma"

const ordem = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" })

/**
 * Junta os alunos que recebem o post e as respostas gravadas. Quem respondeu e depois saiu da
 * turma (ou da escola) continua na lista com a resposta dada.
 */
export function resumirPresenca(
  prazo: Date | null,
  destinatarios: AlunoDestinatario[],
  respostas: RespostaGravada[],
  ultimoLembrete: Date | null = null,
  agora = new Date(),
): ResumoDePresenca {
  const porAluno = new Map<string, ResumoDePresenca["alunos"][number] & { turmaId: string | null }>()
  for (const d of destinatarios) {
    porAluno.set(d.studentId, {
      studentId: d.studentId,
      aluno: d.aluno,
      turma: d.turma,
      turmaId: d.turmaId,
      resposta: null,
      pessoas: 0,
      respondidoPor: null,
      respondidoEm: null,
    })
  }
  for (const r of respostas) {
    porAluno.set(r.studentId, {
      studentId: r.studentId,
      aluno: r.aluno,
      turma: r.turma,
      turmaId: r.turmaId,
      resposta: r.resposta,
      pessoas: r.resposta === "VOU" ? r.pessoas : 0,
      respondidoPor: r.respondidoPor,
      respondidoEm: r.respondidoEm.toISOString(),
    })
  }

  const linhas = [...porAluno.values()].sort((a, b) => ordem.compare(a.turma, b.turma) || ordem.compare(a.aluno, b.aluno))
  const totais = { vao: 0, naoVao: 0, semResposta: 0, pessoas: 0 }
  const turmas = new Map<string, ResumoDePresenca["porTurma"][number]>()
  for (const linha of linhas) {
    const turmaId = linha.turmaId ?? ""
    const turma = turmas.get(turmaId) ?? { turmaId, turma: linha.turma, vao: 0, naoVao: 0, semResposta: 0, pessoas: 0 }
    for (const alvo of [totais, turma]) {
      if (linha.resposta === "VOU") {
        alvo.vao++
        alvo.pessoas += linha.pessoas
      } else if (linha.resposta === "NAO_VOU") alvo.naoVao++
      else alvo.semResposta++
    }
    turmas.set(turmaId, turma)
  }

  return {
    prazo: prazo?.toISOString() ?? null,
    ultimoLembreteEm: ultimoLembrete?.toISOString() ?? null,
    proximoLembreteEm: proximoLembrete(ultimoLembrete, agora)?.toISOString() ?? null,
    totais,
    porTurma: [...turmas.values()],
    alunos: linhas.map((l) => ({
      studentId: l.studentId,
      aluno: l.aluno,
      turma: l.turma,
      resposta: l.resposta,
      pessoas: l.pessoas,
      respondidoPor: l.respondidoPor,
      respondidoEm: l.respondidoEm,
    })),
  }
}
