// Um evento da escola para várias turmas vira um registro por turma (cada turma continua dona do
// seu, para professores e responsáveis verem só o que é deles), todos com o mesmo groupId. As
// telas juntam os registros do mesmo envio num item só: quem vê várias turmas vê o evento uma vez.
// Sem imports de servidor: os componentes também usam nomeDasTurmas.

export interface Turma {
  id: string
  name: string
  grade: string
}

export const chaveDoEnvio = (registro: { id: string; groupId: string | null }) => registro.groupId ?? registro.id

/** Junta os registros do mesmo envio, na ordem em que o primeiro de cada envio aparece. */
export function agruparPorEnvio<T extends { id: string; groupId: string | null }>(registros: T[]): T[][] {
  const envios = new Map<string, T[]>()
  for (const registro of registros) {
    const chave = chaveDoEnvio(registro)
    const envio = envios.get(chave)
    if (envio) envio.push(registro)
    else envios.set(chave, [registro])
  }
  return [...envios.values()]
}

const ordemDasTurmas = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" })

/** As turmas do envio, sem repetir, em ordem ("1º ano A" antes de "2º ano B"). */
export function turmasDoEnvio(registros: { class: Turma | null }[]): Turma[] {
  const porId = new Map<string, Turma>()
  for (const { class: turma } of registros) if (turma && !porId.has(turma.id)) porId.set(turma.id, turma)
  return [...porId.values()].sort((a, b) => ordemDasTurmas.compare(a.name, b.name))
}

/**
 * Leituras do envio: cada responsável conta uma vez, mesmo com filhos em mais de uma turma (e uma
 * linha em cada registro). Conta como lido se ele abriu o evento em qualquer um dos registros.
 */
export function leiturasDoEnvio(destinatarios: { userId: string; readAt: Date | null }[]) {
  const leuPorResponsavel = new Map<string, boolean>()
  for (const { userId, readAt } of destinatarios) {
    leuPorResponsavel.set(userId, (leuPorResponsavel.get(userId) ?? false) || readAt !== null)
  }
  return {
    totalRecipients: leuPorResponsavel.size,
    readCount: [...leuPorResponsavel.values()].filter(Boolean).length,
  }
}

/** A primeira leitura do responsável entre os registros do envio, ou null se ele não abriu. */
export function primeiraLeitura(leituras: (Date | null | undefined)[]): Date | null {
  const datas = leituras.filter((data): data is Date => data instanceof Date)
  if (datas.length === 0) return null
  return datas.reduce((primeira, data) => (data < primeira ? data : primeira))
}

const listaDeTurmas = new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" })

/** Nome curto para cartões e painéis: "Infantil 5", "Infantil 5 e 1º ano A" ou "3 turmas". */
export function nomeDasTurmas(turmas: { name: string }[]): string {
  if (turmas.length === 0) return ""
  if (turmas.length <= 2) return listaDeTurmas.format(turmas.map((t) => t.name))
  return `${turmas.length} turmas`
}

/** Todas as turmas por extenso, para o detalhe do evento. */
export function todasAsTurmas(turmas: { name: string }[]): string {
  return listaDeTurmas.format(turmas.map((t) => t.name))
}
