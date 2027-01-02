const FUSO = "America/Sao_Paulo"

const diaDaSemana = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "short", day: "2-digit", month: "2-digit" })
const diaCurto = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" })

/** "seg., 08/12" no horário de Brasília */
export function formatarDiaDaSemana(data: Date | string): string {
  return diaDaSemana.format(new Date(data))
}

/** "08/12/2026" no horário de Brasília */
export function formatarData(data: Date | string): string {
  return diaCurto.format(new Date(data))
}

const SO_DATA = /^\d{4}-\d{2}-\d{2}$/

/** "2027-01-10": só a data, sem hora (como o campo de data das telas manda) */
export function ehSoData(valor: string): boolean {
  return SO_DATA.test(valor.trim())
}

/**
 * Data de uma atividade (entrega da lição, dia do evento). Só a data vira 12:00 UTC daquele dia,
 * que é 09:00 em Brasília: o horário de Brasília (formatarData) e a data UTC (grade do calendário)
 * mostram o mesmo dia. Gravada como meia-noite UTC, aparecia como o dia anterior em Brasília.
 * Data e hora (ISO) ficam como vieram.
 */
export function lerDataDaAtividade(valor: string): Date {
  const texto = valor.trim()
  return new Date(ehSoData(texto) ? `${texto}T12:00:00.000Z` : texto)
}
