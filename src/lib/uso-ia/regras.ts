import { hojeISO, inicioDoDia } from "@/lib/assistant/formato"

// Regras do uso de IA: preços, quantos "usos" cada pedido desconta, o mês da cota e os limites.
// Funções puras, sem banco, para dar para testar. O registro e a conferência no banco ficam em
// src/lib/services/ai-usage.service.ts.

export type RecursoDeIA = "ASSISTANT" | "LESSON"

/**
 * Usos descontados da cota da escola por pedido que deu certo. A escola vê usos, não tokens nem
 * dólar. A lição usa o Opus, bem mais caro que o Haiku do assistente: o peso é provisório, até
 * medir o custo de lições reais.
 */
export const USOS_POR_RECURSO: Record<RecursoDeIA, number> = {
  ASSISTANT: 1,
  LESSON: 20,
}

export const NOME_DO_RECURSO: Record<RecursoDeIA, string> = {
  ASSISTANT: "Perguntas ao assistente",
  LESSON: "Lições geradas",
}

export const PADROES = {
  /** Cota de uma escola nova. Igual ao default da coluna schools.ai_monthly_limit. */
  limiteMensalDaEscola: 2000,
  /** Contra abuso: usos por pessoa por dia. Pedido que falhou conta 1 aqui (mas não na cota da escola). */
  limiteDiarioPorPessoa: 100,
  /** O painel do admin marca a escola a partir daqui. */
  alertaEmPorcentagem: 80,
  /** O painel do assistente e o gerador de lição avisam quantos usos restam a partir daqui. */
  avisoEmPorcentagem: 90,
  /** Reais por dólar, para o painel do admin. Aproximado: troque com IA_COTACAO_DOLAR. */
  cotacaoDoDolar: 6,
}

export function cotacaoDoDolar(valor = process.env.IA_COTACAO_DOLAR): number {
  const numero = Number(String(valor ?? "").replace(",", "."))
  return Number.isFinite(numero) && numero > 0 ? numero : PADROES.cotacaoDoDolar
}

// ---------- Preços ----------

interface Preco {
  /** Dólar por milhão de tokens */
  entrada: number
  saida: number
  escritaDeCache: number
  leituraDeCache: number
}

interface PrecoDoModelo extends Preco {
  /** Prompts acima desse total de tokens (entrada + cache) pagam outra tabela. */
  contextoLongo?: { acimaDe: number } & Preco
}

/**
 * Tabela oficial em https://platform.claude.com/docs/en/about-claude/pricing (conferida em
 * 13/12/2026). Escrita de cache: a de 5 minutos, a padrão. O raciocínio do modelo vem somado nos
 * tokens de saída.
 */
export const PRECOS: Record<string, PrecoDoModelo> = {
  "claude-haiku-5-5": {
    entrada: 0.1,
    saida: 0.5,
    escritaDeCache: 0.125,
    leituraDeCache: 0.01,
    contextoLongo: { acimaDe: 100_000, entrada: 0.5, saida: 2.5, escritaDeCache: 0.625, leituraDeCache: 0.05 },
  },
  "claude-sonnet-5-5": { entrada: 2, saida: 10, escritaDeCache: 2.5, leituraDeCache: 0.1 },
  "claude-opus-5-5": { entrada: 4, saida: 20, escritaDeCache: 5, leituraDeCache: 0.2 },
}

/** Modelo fora da tabela: cobra como o mais caro, para o custo nunca aparecer menor do que é. */
const PRECO_DESCONHECIDO = PRECOS["claude-opus-5-5"]

/** O `usage` de uma resposta da API (campos com o nome da API). */
export interface TokensDaChamada {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
}

export function precoDoModelo(modelo: string): PrecoDoModelo {
  return PRECOS[modelo] ?? PRECO_DESCONHECIDO
}

/** Custo em dólar de uma chamada à API. Cada chamada tem o preço calculado sozinha. */
export function custoDaChamada(modelo: string, uso: TokensDaChamada): number {
  const leitura = uso.cache_read_input_tokens ?? 0
  const escrita = uso.cache_creation_input_tokens ?? 0
  const base = precoDoModelo(modelo)
  const prompt = uso.input_tokens + leitura + escrita
  const preco = base.contextoLongo && prompt > base.contextoLongo.acimaDe ? base.contextoLongo : base
  return (
    (uso.input_tokens * preco.entrada +
      uso.output_tokens * preco.saida +
      escrita * preco.escritaDeCache +
      leitura * preco.leituraDeCache) /
    1_000_000
  )
}

export interface TotalDoPedido {
  chamadas: number
  tokensDeEntrada: number
  tokensDeSaida: number
  tokensLidosDoCache: number
  tokensGravadosNoCache: number
  custoUsd: number
}

/** Soma as chamadas de um pedido (o assistente faz uma por ida às ferramentas). */
export function somarChamadas(modelo: string, chamadas: TokensDaChamada[]): TotalDoPedido {
  return chamadas.reduce<TotalDoPedido>(
    (total, uso) => ({
      chamadas: total.chamadas + 1,
      tokensDeEntrada: total.tokensDeEntrada + uso.input_tokens,
      tokensDeSaida: total.tokensDeSaida + uso.output_tokens,
      tokensLidosDoCache: total.tokensLidosDoCache + (uso.cache_read_input_tokens ?? 0),
      tokensGravadosNoCache: total.tokensGravadosNoCache + (uso.cache_creation_input_tokens ?? 0),
      custoUsd: total.custoUsd + custoDaChamada(modelo, uso),
    }),
    { chamadas: 0, tokensDeEntrada: 0, tokensDeSaida: 0, tokensLidosDoCache: 0, tokensGravadosNoCache: 0, custoUsd: 0 },
  )
}

// ---------- Datas da cota ----------

export interface Periodo {
  /** "2026-12" */
  chave: string
  inicio: Date
  /** Primeiro instante do período seguinte */
  fim: Date
}

function mesSeguinte(ano: number, mes: number): [number, number] {
  return mes === 12 ? [ano + 1, 1] : [ano, mes + 1]
}

function chaveDoMes(ano: number, mes: number): string {
  return `${ano}-${String(mes).padStart(2, "0")}`
}

function periodoDoMes(ano: number, mes: number, fuso: string): Periodo {
  const [anoSeguinte, seguinte] = mesSeguinte(ano, mes)
  return {
    chave: chaveDoMes(ano, mes),
    inicio: inicioDoDia(`${chaveDoMes(ano, mes)}-01`, fuso),
    fim: inicioDoDia(`${chaveDoMes(anoSeguinte, seguinte)}-01`, fuso),
  }
}

/** O mês da cota no fuso da escola: começa no dia 1 à meia-noite e não acumula sobra. */
export function mesDaCota(fuso: string, agora = new Date()): Periodo {
  const [ano, mes] = hojeISO(fuso, agora).split("-").map(Number)
  return periodoDoMes(ano, mes, fuso)
}

/** Os últimos `quantos` meses, do mais recente (o atual) para o mais antigo. */
export function ultimosMeses(fuso: string, quantos: number, agora = new Date()): Periodo[] {
  let [ano, mes] = hojeISO(fuso, agora).split("-").map(Number)
  const meses: Periodo[] = []
  for (let i = 0; i < quantos; i++) {
    meses.push(periodoDoMes(ano, mes, fuso))
    ;[ano, mes] = mes === 1 ? [ano - 1, 12] : [ano, mes - 1]
  }
  return meses
}

/** O dia de hoje no fuso da escola, para o limite por pessoa. */
export function diaDeHoje(fuso: string, agora = new Date()): Periodo {
  const hoje = hojeISO(fuso, agora)
  const amanha = new Date(inicioDoDia(hoje, fuso).getTime() + 36 * 60 * 60 * 1000)
  return { chave: hoje, inicio: inicioDoDia(hoje, fuso), fim: inicioDoDia(hojeISO(fuso, amanha), fuso) }
}

/** "01/01" */
export function diaEMes(data: Date, fuso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, day: "2-digit", month: "2-digit" }).format(data)
}

/** "dezembro de 2026" */
export function nomeDoMes(periodo: Periodo, fuso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, month: "long", year: "numeric" }).format(periodo.inicio)
}

export const numero = (valor: number) => new Intl.NumberFormat("pt-BR").format(valor)

/** "1 uso", "2.000 usos" */
export const usos = (valor: number) => `${numero(valor)} ${valor === 1 ? "uso" : "usos"}`

/** "Dezembro de 2026" para títulos (o CSS capitalize deixaria "Dezembro De 2026") */
export const comMaiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

// ---------- Limites ----------

export interface SituacaoDaCota {
  ativa: boolean
  limiteMensal: number
  usadosNoMes: number
  usadosHojePelaPessoa: number
  /** Quando o contador da escola zera */
  renovaEm: Date
  fuso: string
}

export interface Bloqueio {
  status: 403 | 429
  mensagem: string
}

/** Se o pedido pode seguir. Nada de chamar a IA quando bloqueia: o pedido não custa nada. */
export function conferirCota(situacao: SituacaoDaCota, recurso: RecursoDeIA): Bloqueio | null {
  const { ativa, limiteMensal, usadosNoMes, usadosHojePelaPessoa, renovaEm, fuso } = situacao
  const peso = USOS_POR_RECURSO[recurso]
  if (!ativa) {
    return { status: 403, mensagem: "A IA está desligada para esta escola. Fale com a coordenação." }
  }
  if (limiteMensal <= 0) {
    return { status: 429, mensagem: "A escola não tem usos de IA disponíveis este mês. Fale com a coordenação." }
  }
  const restantes = Math.max(0, limiteMensal - usadosNoMes)
  if (restantes === 0) {
    return {
      status: 429,
      mensagem:
        `A escola já usou os ${numero(limiteMensal)} usos de IA deste mês. ` +
        `O limite renova em ${diaEMes(renovaEm, fuso)}. Fale com a coordenação se precisar de mais.`,
    }
  }
  if (restantes < peso) {
    return {
      status: 429,
      mensagem:
        `Restam ${numero(restantes)} usos de IA da escola este mês, e cada lição gerada usa ${peso}. ` +
        `O limite renova em ${diaEMes(renovaEm, fuso)}.`,
    }
  }
  if (usadosHojePelaPessoa + peso > PADROES.limiteDiarioPorPessoa) {
    return {
      status: 429,
      mensagem: `Você chegou ao limite de ${PADROES.limiteDiarioPorPessoa} usos de IA por dia. Amanhã libera de novo.`,
    }
  }
  return null
}

/** "Restam 180 usos de IA da escola este mês." a partir de 90% da cota; antes disso, nada. */
export function avisoDeCota(situacao: Pick<SituacaoDaCota, "limiteMensal" | "usadosNoMes">): string | null {
  const { limiteMensal, usadosNoMes } = situacao
  if (limiteMensal <= 0 || usadosNoMes < (limiteMensal * PADROES.avisoEmPorcentagem) / 100) return null
  const restantes = Math.max(0, limiteMensal - usadosNoMes)
  if (restantes === 0) return null
  return `${restantes === 1 ? "Resta 1 uso" : `Restam ${numero(restantes)} usos`} de IA da escola este mês.`
}

/** Porcentagem da cota usada, de 0 a 100 (escola sem cota conta como cheia). */
export function porcentagemUsada(usados: number, limite: number): number {
  if (limite <= 0) return 100
  return Math.min(100, Math.round((usados / limite) * 100))
}

// ---------- Valores na tela ----------

/** "US$ 0,41"; valores abaixo de 1 centavo com 4 casas ("US$ 0,0013"), para não virar zero. */
export function dolar(valor: number): string {
  const casas = valor > 0 && valor < 0.01 ? 4 : 2
  return `US$ ${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(valor)}`
}

export function reais(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor)
}
