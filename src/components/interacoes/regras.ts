// Regras das telas de interação da escola (opções ao publicar, painel de interações e
// acompanhamento) que não dependem do React. Funções puras, testadas em regras.test.ts.
// As regras do prazo são as mesmas do servidor (src/lib/feed/regras.ts): a tela recusa antes
// o que a API recusaria, com a mesma conta.
import { inicioDoDia } from "@/lib/assistant/formato"
import {
  FUSO_DO_FEED,
  diaEHoraEmSaoPaulo,
  diaEmSaoPaulo,
  fimDoDiaEmSaoPaulo,
  lerPrazoDaPresenca,
  presencaEncerrada,
  somarDias,
} from "@/lib/feed/regras"
import { REACOES, type Reacao, type ResultadoDoLembrete, type ResumoDePresenca, type TipoDoPost } from "@/lib/feed/tipos"

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

// ---------------------------------------------------------------------------
// Prazo da presença (formulários)
// ---------------------------------------------------------------------------

/** O prazo como os campos da tela guardam: dia (AAAA-MM-DD) e hora (HH:MM), os dois opcionais. */
export interface CampoDoPrazo {
  data: string
  hora: string
}

export const PRAZO_VAZIO: CampoDoPrazo = { data: "", hora: "" }

const HORA = /^(\d{2}):(\d{2})$/

/**
 * O prazoDaPresenca que vai para a API. Sem dia: null (sem prazo próprio). Só o dia: "AAAA-MM-DD",
 * que o servidor lê como 23:59 desse dia em Brasília. Dia e hora: o instante em Brasília, em ISO.
 */
export function prazoParaAPI(prazo: CampoDoPrazo): string | null {
  const data = prazo.data.trim()
  if (!data) return null
  const hora = HORA.exec(prazo.hora.trim())
  if (!hora) return data
  const minutos = Number(hora[1]) * 60 + Number(hora[2])
  const inicio = inicioDoDia(data, FUSO_DO_FEED)
  if (Number.isNaN(inicio.getTime())) return data
  return new Date(inicio.getTime() + minutos * 60_000).toISOString()
}

/**
 * O que está errado no prazo, ou null. Prazo vazio vale (sem prazo próprio). Prazo no passado ou
 * depois do dia do evento não vale.
 */
export function erroDoPrazo(prazo: CampoDoPrazo, agora: Date, diaDoEvento?: string | null): string | null {
  if (!prazo.data.trim()) return prazo.hora.trim() ? "Escolha também o dia do prazo" : null
  const lido = lerPrazoDaPresenca(prazoParaAPI(prazo), agora)
  if ("erro" in lido) return lido.erro === "O prazo da presença já passou" ? "Esse prazo já passou. Escolha um dia e uma hora que ainda vão chegar." : lido.erro
  if (diaDoEvento && lido.prazo && lido.prazo.getTime() > fimDoDiaEmSaoPaulo(diaDoEvento).getTime()) {
    return "O prazo precisa terminar até o dia do evento"
  }
  return null
}

/** "10/01" a partir de "2027-01-10" */
const diaEMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`

/** O que vale quando o prazo fica vazio (ou só tem o dia), para a linha de ajuda embaixo dos campos. */
export function ajudaDoPrazo(prazo: CampoDoPrazo, diaDoEvento?: string | null): string {
  const data = prazo.data.trim()
  if (data && !prazo.hora.trim()) return `As famílias respondem até 23:59 de ${diaEMes(data)}.`
  if (data) return `As famílias respondem até ${diaEMes(data)} às ${prazo.hora.trim()}.`
  if (diaDoEvento) return `Sem prazo, vale até o fim do dia do evento (${diaEMes(diaDoEvento)} às 23:59).`
  return "Sem prazo, as famílias podem responder a qualquer momento."
}

/** Hoje (AAAA-MM-DD) em Brasília: o menor dia que o campo do prazo aceita. */
export const hojeEmSaoPaulo = (agora: Date) => diaEmSaoPaulo(agora)

// ---------------------------------------------------------------------------
// Presença (painel)
// ---------------------------------------------------------------------------

export function situacaoDaPresenca(prazo: string | null, agora: Date): { encerrada: boolean; texto: string } {
  if (!prazo) return { encerrada: false, texto: "Sem prazo para responder" }
  const data = new Date(prazo)
  if (presencaEncerrada(data, agora)) return { encerrada: true, texto: `Encerrada em ${diaEHoraEmSaoPaulo(data)}` }
  return { encerrada: false, texto: `Aberta até ${diaEHoraEmSaoPaulo(data)}` }
}

/**
 * Porcentagens inteiras que somam 100 (maiores restos): 1, 1, 1 vira 34, 33, 33 e não 33, 33, 33.
 * Tudo zero: tudo zero.
 */
export function porcentagens(valores: number[]): number[] {
  const total = valores.reduce((soma, v) => soma + v, 0)
  if (total <= 0) return valores.map(() => 0)
  const exatas = valores.map((v) => (v / total) * 100)
  const inteiras = exatas.map(Math.floor)
  let falta = 100 - inteiras.reduce((soma, v) => soma + v, 0)
  const ordem = exatas.map((v, i) => ({ i, resto: v - Math.floor(v) })).sort((a, b) => b.resto - a.resto || a.i - b.i)
  for (const { i } of ordem) {
    if (falta <= 0) break
    inteiras[i]++
    falta--
  }
  return inteiras
}

export interface NumerosDaPresenca {
  alunos: number
  responderam: number
  vao: number
  naoVao: number
  semResposta: number
  pessoas: number
  // Fatias da barra e dos cartões, em % dos alunos
  pct: { vao: number; naoVao: number; semResposta: number }
}

export function numerosDaPresenca(totais: ResumoDePresenca["totais"]): NumerosDaPresenca {
  const { vao, naoVao, semResposta, pessoas } = totais
  const [pVao, pNaoVao, pSem] = porcentagens([vao, naoVao, semResposta])
  return {
    alunos: vao + naoVao + semResposta,
    responderam: vao + naoVao,
    vao,
    naoVao,
    semResposta,
    pessoas,
    pct: { vao: pVao, naoVao: pNaoVao, semResposta: pSem },
  }
}

/** "8 vão · 2 não vão · 20 sem resposta" */
export function resumoDaPresencaEmTexto(totais: ResumoDePresenca["totais"]): string {
  return `${totais.vao} ${totais.vao === 1 ? "vai" : "vão"} · ${totais.naoVao} ${totais.naoVao === 1 ? "não vai" : "não vão"} · ${totais.semResposta} sem resposta`
}

export type FiltroDeResposta = "todos" | "vao" | "naoVao" | "semResposta"

export const FILTROS_DE_RESPOSTA: { valor: FiltroDeResposta; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "vao", rotulo: "Vão" },
  { valor: "naoVao", rotulo: "Não vão" },
  { valor: "semResposta", rotulo: "Sem resposta" },
]

type AlunoDaPresenca = ResumoDePresenca["alunos"][number]

const casa = (aluno: AlunoDaPresenca, filtro: FiltroDeResposta) =>
  filtro === "todos" ||
  (filtro === "vao" && aluno.resposta === "VOU") ||
  (filtro === "naoVao" && aluno.resposta === "NAO_VOU") ||
  (filtro === "semResposta" && aluno.resposta === null)

/** Sem acento e em minúsculas, para a busca achar "Joao" em "João". */
export const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").trim()

/** Os alunos da lista pela resposta e pela busca (nome do aluno, turma ou quem respondeu). */
export function filtrarAlunos<T extends AlunoDaPresenca>(alunos: T[], filtro: FiltroDeResposta, busca: string): T[] {
  const termo = normalizar(busca)
  return alunos.filter(
    (a) =>
      casa(a, filtro) &&
      (!termo || [a.aluno, a.turma, a.respondidoPor ?? ""].some((campo) => normalizar(campo).includes(termo))),
  )
}

export function contarPorFiltro(alunos: AlunoDaPresenca[]): Record<FiltroDeResposta, number> {
  return {
    todos: alunos.length,
    vao: alunos.filter((a) => casa(a, "vao")).length,
    naoVao: alunos.filter((a) => casa(a, "naoVao")).length,
    semResposta: alunos.filter((a) => casa(a, "semResposta")).length,
  }
}

// ---------------------------------------------------------------------------
// Lembrete de presença
// ---------------------------------------------------------------------------

export interface EstadoDoLembrete {
  podeEnviar: boolean
  // Linha embaixo do botão (último lembrete, por que está desligado), ou null
  aviso: string | null
}

/** Um lembrete por post a cada 24 horas; presença encerrada ou todos responderam: nada a lembrar. */
export function estadoDoLembrete(
  presenca: Pick<ResumoDePresenca, "ultimoLembreteEm" | "proximoLembreteEm" | "totais" | "prazo">,
  agora: Date,
): EstadoDoLembrete {
  const ultimo = presenca.ultimoLembreteEm ? new Date(presenca.ultimoLembreteEm) : null
  const proximo = presenca.proximoLembreteEm ? new Date(presenca.proximoLembreteEm) : null
  if (presenca.prazo && presencaEncerrada(new Date(presenca.prazo), agora)) {
    return { podeEnviar: false, aviso: "O prazo terminou, então não dá mais para lembrar as famílias." }
  }
  if (ultimo && proximo && proximo.getTime() > agora.getTime()) {
    return {
      podeEnviar: false,
      aviso: `Último lembrete em ${diaEHoraEmSaoPaulo(ultimo)} · o próximo pode sair a partir de ${diaEHoraEmSaoPaulo(proximo)}`,
    }
  }
  if (presenca.totais.semResposta === 0) return { podeEnviar: false, aviso: "Todas as famílias já responderam." }
  return { podeEnviar: true, aviso: ultimo ? `Último lembrete em ${diaEHoraEmSaoPaulo(ultimo)}` : null }
}

/** O que o lembrete fez, em palavras simples. */
export function resultadoDoLembrete(resultado: ResultadoDoLembrete): string {
  if (resultado.enviados > 0) {
    return `Lembrete enviado: ${plural(resultado.enviados, "mensagem", "mensagens")} de WhatsApp a caminho das famílias que ainda não responderam.`
  }
  switch (resultado.motivo) {
    case "SEM_PENDENTES":
      return "Nenhuma mensagem saiu: todas as famílias já responderam."
    case "ESCOLA_EM_IMPLANTACAO":
      return "Nenhuma mensagem saiu: a escola ainda está em implantação. Os avisos pelo WhatsApp começam depois que os convites forem enviados, na tela Convites."
    case "SEM_CELULAR":
      return "Nenhuma mensagem saiu: os responsáveis que faltam responder não têm celular cadastrado."
    case "JA_EM_ENVIO":
      return "Nenhuma mensagem nova saiu: as mensagens para esses responsáveis ainda estão sendo enviadas."
    case "FALHA_NO_ENVIO":
      return "O lembrete não saiu por uma falha no envio pelo WhatsApp. Tente de novo em alguns minutos."
    case "ENVIO_INATIVO":
      return "Nenhuma mensagem saiu: o envio pelo WhatsApp não está ativo neste ambiente."
    default:
      return "Nenhuma mensagem saiu."
  }
}

// ---------------------------------------------------------------------------
// Posts (acompanhamento)
// ---------------------------------------------------------------------------

export const ROTULO_DO_TIPO: Record<TipoDoPost, string> = {
  COMUNICADO: "Comunicado",
  LICAO: "Lição",
  RECADO: "Recado",
  EVENTO: "Evento",
}

/** Para quem o post foi: a turma, "Escola toda" (comunicado) ou "Várias turmas" (evento da secretaria). */
export function publicoDoPost(item: { tipo: TipoDoPost; turma: { nome: string } | null }): string {
  if (item.turma) return item.turma.nome
  return item.tipo === "COMUNICADO" ? "Escola toda" : "Várias turmas"
}

const diaEHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO_DO_FEED, hour: "2-digit", minute: "2-digit" })

/** "Hoje às 09:30", "Ontem às 09:30", "08/12 às 09:30" ou, de outro ano, "08/12/2025" (Brasília). */
export function quandoFoi(iso: string, agora: Date): string {
  const data = new Date(iso)
  const dia = diaEmSaoPaulo(data)
  const hoje = diaEmSaoPaulo(agora)
  if (dia === hoje) return `Hoje às ${diaEHora.format(data)}`
  if (dia === somarDias(hoje, -1)) return `Ontem às ${diaEHora.format(data)}`
  if (dia.slice(0, 4) !== hoje.slice(0, 4)) return `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`
  return diaEHoraEmSaoPaulo(data)
}

/** Leitura do post: "12 de 30" e a porcentagem (0 sem destinatários). */
export function leitura(resumo: { destinatarios: number; leram: number }): { texto: string; pct: number } {
  const pct = resumo.destinatarios > 0 ? Math.round((resumo.leram / resumo.destinatarios) * 100) : 0
  return { texto: `${resumo.leram} de ${resumo.destinatarios}`, pct }
}

/** As reações com pelo menos uma, da mais usada para a menos usada (no empate, a ordem de REACOES). */
export function reacoesEmOrdem(contagem: Partial<Record<Reacao, number>>): { reacao: Reacao; emoji: string; total: number }[] {
  const ordem = Object.keys(REACOES) as Reacao[]
  return ordem
    .map((reacao) => ({ reacao, emoji: REACOES[reacao], total: contagem[reacao] ?? 0 }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total || ordem.indexOf(a.reacao) - ordem.indexOf(b.reacao))
}

export const NOME_DA_REACAO: Record<Reacao, string> = {
  CORACAO: "Coração",
  PALMAS: "Palmas",
  RISO: "Risada",
  UAU: "Uau",
  OBRIGADO: "Obrigado",
}
