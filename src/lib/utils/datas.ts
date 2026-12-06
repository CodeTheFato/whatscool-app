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
