// Datas e buscas de texto do assistente. Funções puras, sem banco, para dar para testar.

const FUSO_PADRAO = "America/Sao_Paulo"

/** O fuso cadastrado na escola, ou o de São Paulo se o cadastro tiver um valor que o Intl não conhece. */
export function fusoValido(fuso: string | null | undefined): string {
  if (!fuso) return FUSO_PADRAO
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: fuso })
    return fuso
  } catch {
    return FUSO_PADRAO
  }
}

/** Deslocamento do fuso naquele instante, no formato "-03:00". */
function deslocamento(fuso: string, instante: Date): string {
  const nome = new Intl.DateTimeFormat("en-US", { timeZone: fuso, timeZoneName: "longOffset" })
    .formatToParts(instante)
    .find((parte) => parte.type === "timeZoneName")?.value
  return nome?.match(/GMT([+-]\d{2}:\d{2})/)?.[1] ?? "+00:00"
}

/** Primeiro instante do dia (AAAA-MM-DD) no fuso da escola. */
export function inicioDoDia(dataISO: string, fuso: string): Date {
  return new Date(`${dataISO}T00:00:00.000${deslocamento(fuso, new Date(`${dataISO}T12:00:00Z`))}`)
}

/** Último instante do dia (AAAA-MM-DD) no fuso da escola. */
export function fimDoDia(dataISO: string, fuso: string): Date {
  return new Date(`${dataISO}T23:59:59.999${deslocamento(fuso, new Date(`${dataISO}T12:00:00Z`))}`)
}

/** Hoje no fuso da escola, como AAAA-MM-DD. */
export function hojeISO(fuso: string, agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora)
}

/** "sexta-feira, 12 de dezembro de 2026" */
export function hojePorExtenso(fuso: string, agora = new Date()): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, dateStyle: "full" }).format(agora)
}

/** "sex., 19/12/2026": o dia da semana ajuda a IA a responder "o que tem na sexta?". */
export function dataCurta(data: Date | string | null | undefined, fuso: string): string | null {
  if (!data) return null
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: fuso,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(data))
}

/** Minúsculas e sem acentos: "5º Ano A" e "5o ano a" batem. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[º°]/g, "o")
    .toLowerCase()
    .trim()
}

/** Se o texto contém a busca, ignorando acentos e maiúsculas. Busca vazia aceita tudo. */
export function contem(texto: string | null | undefined, busca: string | undefined): boolean {
  if (!busca?.trim()) return true
  return normalizar(texto ?? "").includes(normalizar(busca))
}

/** Corta um texto longo para não gastar tokens à toa. */
export function trecho(texto: string | null | undefined, limite: number): string {
  const limpo = (texto ?? "").replace(/\s+/g, " ").trim()
  return limpo.length <= limite ? limpo : `${limpo.slice(0, limite - 1).trimEnd()}…`
}
