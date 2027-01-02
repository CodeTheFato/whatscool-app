// Textos do feed: tempo relativo, datas, nomes e links. Tudo no horário de Brasília e sem depender
// dos nomes de mês e de dia do Intl: o servidor (Node) e o navegador podem ter versões diferentes
// das tabelas de idioma, e o HTML do servidor precisa sair igual ao do navegador (hidratação).
// Do Intl só saem os números (dia, mês, hora) no fuso certo.

const FUSO = "America/Sao_Paulo"
const MINUTO = 60_000
const HORA = 60 * MINUTO

const MESES_CURTOS = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."]
const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
]
const DIAS_CURTOS = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."]
const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"]

const partesDoFuso = new Intl.DateTimeFormat("en-US", {
  timeZone: FUSO,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
})

export interface PartesDaData {
  ano: number
  /** 1 a 12 */
  mes: number
  dia: number
  hora: number
  minuto: number
  /** 0 = domingo */
  diaDaSemana: number
  /** Dias desde 1970-01-01 no calendário de Brasília (para comparar "hoje", "ontem", "amanhã") */
  numeroDoDia: number
}

/** Data e hora de um instante no horário de Brasília */
export function partesEmBrasilia(data: Date | string | number): PartesDaData {
  const valores: Record<string, number> = {}
  for (const parte of partesDoFuso.formatToParts(new Date(data))) {
    if (parte.type !== "literal") valores[parte.type] = Number(parte.value)
  }
  const { year: ano, month: mes, day: dia, minute: minuto } = valores
  const hora = valores.hour % 24
  const numeroDoDia = Math.floor(Date.UTC(ano, mes - 1, dia) / (24 * HORA))
  return { ano, mes, dia, hora, minuto, diaDaSemana: new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay(), numeroDoDia }
}

const doisDigitos = (n: number) => String(n).padStart(2, "0")

/** "14:05" */
export function formatarHora(data: Date | string | number): string {
  const p = partesEmBrasilia(data)
  return `${doisDigitos(p.hora)}:${doisDigitos(p.minuto)}`
}

/** "sex., 10/01" */
export function formatarDiaCurto(data: Date | string | number): string {
  const p = partesEmBrasilia(data)
  return `${DIAS_CURTOS[p.diaDaSemana]}, ${doisDigitos(p.dia)}/${doisDigitos(p.mes)}`
}

/** "sex., 10/01 às 23:59" */
export function formatarDiaEHora(data: Date | string | number): string {
  return `${formatarDiaCurto(data)} às ${formatarHora(data)}`
}

/** "quinta-feira, 1 de janeiro de 2027 às 14:30" (dica ao passar o mouse na hora do post) */
export function formatarDataCompleta(data: Date | string | number): string {
  const p = partesEmBrasilia(data)
  return `${DIAS[p.diaDaSemana]}, ${p.dia} de ${MESES[p.mes - 1]} de ${p.ano} às ${formatarHora(data)}`
}

/** "quinta-feira, 1 de janeiro" (o dia de hoje no topo do feed) */
export function formatarDiaPorExtenso(data: Date | string | number): string {
  const p = partesEmBrasilia(data)
  return `${DIAS[p.diaDaSemana]}, ${p.dia} de ${MESES[p.mes - 1]}`
}

/**
 * Quando o post saiu, como nas redes sociais: "agora", "há 5 min", "há 2 h", "ontem",
 * "12 de jan." (este ano) ou "12/01/2026" (ano passado).
 */
export function tempoRelativo(publicadoEm: Date | string | number, agora: number): string {
  const instante = new Date(publicadoEm).getTime()
  const diferenca = agora - instante
  if (diferenca < MINUTO) return "agora"
  if (diferenca < HORA) return `há ${Math.floor(diferenca / MINUTO)} min`
  if (diferenca < 24 * HORA) return `há ${Math.floor(diferenca / HORA)} h`
  const quando = partesEmBrasilia(instante)
  const hoje = partesEmBrasilia(agora)
  if (hoje.numeroDoDia - quando.numeroDoDia === 1) return "ontem"
  if (quando.ano === hoje.ano) return `${quando.dia} de ${MESES_CURTOS[quando.mes - 1]}`
  return `${doisDigitos(quando.dia)}/${doisDigitos(quando.mes)}/${quando.ano}`
}

/** "hoje", "amanhã", "ontem" ou "sex., 10/01": para a entrega da lição e o dia do evento */
export function diaRelativo(data: Date | string | number, agora: number): string {
  const diferenca = partesEmBrasilia(data).numeroDoDia - partesEmBrasilia(agora).numeroDoDia
  if (diferenca === 0) return "hoje"
  if (diferenca === 1) return "amanhã"
  if (diferenca === -1) return "ontem"
  return formatarDiaCurto(data)
}

/** "Bom dia", "Boa tarde" ou "Boa noite" pela hora de Brasília */
export function saudacao(agora: number): string {
  const { hora } = partesEmBrasilia(agora)
  if (hora >= 5 && hora < 12) return "Bom dia"
  if (hora >= 12 && hora < 18) return "Boa tarde"
  return "Boa noite"
}

/** "Lucas Oliveira" → "Lucas" */
export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? ""
}

/** ["Lucas", "Sofia", "Ana"] → "Lucas, Sofia e Ana" */
export function listaDeNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? ""
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`
}

/** "1 reação", "3 reações" */
export function plural(total: number, singular: string, pluralDaPalavra: string): string {
  return `${total} ${total === 1 ? singular : pluralDaPalavra}`
}

// ---------------------------------------------------------------------------
// Links no texto
// ---------------------------------------------------------------------------

export type ParteDoTexto = { tipo: "texto"; valor: string } | { tipo: "link"; valor: string; href: string }

// http(s):// ou www., até o próximo espaço. Sem HTML: o texto vira nós de texto do React.
const URL_NO_TEXTO = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi
// Pontuação que costuma fechar a frase e não faz parte do link
const PONTUACAO_NO_FIM = /[.,;:!?…'"»)\]]+$/

function aparar(url: string): string {
  let resto = url.replace(PONTUACAO_NO_FIM, "")
  // Parêntese de fechamento que faz parte do link (ex.: Wikipédia) fica, se houver um de abertura
  const sobra = url.slice(resto.length)
  if (sobra.startsWith(")") && (resto.match(/\(/g)?.length ?? 0) > (resto.match(/\)/g)?.length ?? 0)) resto += ")"
  return resto
}

/**
 * Separa o texto em pedaços de texto e links (só http e https). A tela mostra cada pedaço como
 * texto do React, nunca como HTML: nada do que a escola escreveu vira código na página.
 */
export function partesDoTexto(texto: string): ParteDoTexto[] {
  const partes: ParteDoTexto[] = []
  let inicio = 0
  for (const encontrado of texto.matchAll(URL_NO_TEXTO)) {
    const url = aparar(encontrado[0])
    const posicao = encontrado.index ?? 0
    if (!url || /^(?:https?:\/\/|www\.)$/i.test(url)) continue
    if (posicao > inicio) partes.push({ tipo: "texto", valor: texto.slice(inicio, posicao) })
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`
    partes.push({ tipo: "link", valor: url, href })
    inicio = posicao + url.length
  }
  if (inicio < texto.length) partes.push({ tipo: "texto", valor: texto.slice(inicio) })
  return partes
}
