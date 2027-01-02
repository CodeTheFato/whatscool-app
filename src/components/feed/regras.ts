// Regras puras das telas do feed (sem React): reação otimista, pendências do "Precisa de você",
// filtros e junção de páginas. Testes em regras.test.ts.
import {
  REACOES,
  type ItemDoFeed,
  type PrecisaDeVoce,
  type Reacao,
  type ReacoesDoPost,
  type TipoDoPost,
} from "@/lib/feed/tipos"

// ---------------------------------------------------------------------------
// Reações
// ---------------------------------------------------------------------------

export const ORDEM_DAS_REACOES = Object.keys(REACOES) as Reacao[]

/** Nome de cada reação para as pessoas (botão, dica e leitor de tela) */
export const NOME_DA_REACAO: Record<Reacao, string> = {
  CORACAO: "Amei",
  PALMAS: "Palmas",
  RISO: "Haha",
  UAU: "Uau",
  OBRIGADO: "Obrigado",
}

/**
 * As reações depois de quem está vendo escolher `nova` (null = tirar a dele), antes de o servidor
 * responder. Tira a reação anterior da contagem e soma a nova.
 */
export function aplicarReacao(reacoes: ReacoesDoPost, nova: Reacao | null): ReacoesDoPost {
  if (reacoes.minha === nova) return reacoes
  const contagem: Partial<Record<Reacao, number>> = { ...reacoes.contagem }
  if (reacoes.minha) {
    const restante = (contagem[reacoes.minha] ?? 0) - 1
    if (restante > 0) contagem[reacoes.minha] = restante
    else delete contagem[reacoes.minha]
  }
  if (nova) contagem[nova] = (contagem[nova] ?? 0) + 1
  const total = Object.values(contagem).reduce((soma, n) => soma + (n ?? 0), 0)
  return { ...reacoes, contagem, total, minha: nova }
}

/** O que um toque no botão principal faz: sem reação, coração; com qualquer reação, tira. */
export function reacaoDoToque(minha: Reacao | null): Reacao | null {
  return minha === null ? "CORACAO" : null
}

/** As reações mais usadas no post (até `quantas`), da maior contagem para a menor */
export function reacoesPrincipais(contagem: ReacoesDoPost["contagem"], quantas = 3): Reacao[] {
  return ORDEM_DAS_REACOES.filter((r) => (contagem[r] ?? 0) > 0)
    .sort((a, b) => (contagem[b] ?? 0) - (contagem[a] ?? 0) || ORDEM_DAS_REACOES.indexOf(a) - ORDEM_DAS_REACOES.indexOf(b))
    .slice(0, quantas)
}

// ---------------------------------------------------------------------------
// "Precisa de você"
// ---------------------------------------------------------------------------

function comTotal(precisa: Omit<PrecisaDeVoce, "total">): PrecisaDeVoce {
  return {
    ...precisa,
    total:
      precisa.cientesPendentes.length +
      precisa.presencasPendentes.length +
      precisa.licoesParaAmanha.length +
      precisa.eventosDeHoje.length +
      precisa.autorizacoesPendentes.length,
  }
}

/**
 * O bloco depois de uma ação no post, antes de buscar de novo no servidor: o ciente dado sai da
 * lista, e a presença sai quando todos os filhos responderam (senão fica só com quem falta).
 */
export function atualizarPendencias(precisa: PrecisaDeVoce, item: ItemDoFeed): PrecisaDeVoce {
  const cientesPendentes = item.cienteEm
    ? precisa.cientesPendentes.filter((p) => p.chave !== item.chave)
    : precisa.cientesPendentes

  let presencasPendentes = precisa.presencasPendentes
  if (item.presenca) {
    const faltam = item.presenca.encerrada ? [] : item.presenca.respostas.filter((r) => r.resposta === null).map((r) => r.aluno)
    presencasPendentes = precisa.presencasPendentes.flatMap((p) => {
      if (p.chave !== item.chave) return [p]
      return faltam.length > 0 ? [{ ...p, filhos: faltam }] : []
    })
  }

  if (cientesPendentes === precisa.cientesPendentes && presencasPendentes === precisa.presencasPendentes) return precisa
  return comTotal({ ...precisa, cientesPendentes, presencasPendentes })
}

// ---------------------------------------------------------------------------
// Filtros
// ---------------------------------------------------------------------------

export const TIPOS_DO_FILTRO: TipoDoPost[] = ["COMUNICADO", "LICAO", "EVENTO", "RECADO"]

/** ?tipo= da URL: um dos tipos do post, ou null (tudo) */
export function lerTipoDoFiltro(valor: string | string[] | null | undefined): TipoDoPost | null {
  const texto = Array.isArray(valor) ? valor[0] : valor
  const tipo = texto?.toUpperCase()
  return TIPOS_DO_FILTRO.find((t) => t === tipo) ?? null
}

export interface Filtro {
  tipo: TipoDoPost | null
  /** studentId; null = todos os filhos */
  filho: string | null
}

export function passaNoFiltro(item: ItemDoFeed, filtro: Filtro): boolean {
  if (filtro.tipo && item.tipo !== filtro.tipo) return false
  if (filtro.filho && !item.filhos.some((f) => f.id === filtro.filho)) return false
  return true
}

/** "/parents?tipo=LICAO&filho=..." para o endereço refletir o filtro (voltar e compartilhar) */
export function enderecoDoFiltro(base: string, filtro: Filtro): string {
  const busca = new URLSearchParams()
  if (filtro.tipo) busca.set("tipo", filtro.tipo)
  if (filtro.filho) busca.set("filho", filtro.filho)
  const texto = busca.toString()
  return texto ? `${base}?${texto}` : base
}

// ---------------------------------------------------------------------------
// Páginas
// ---------------------------------------------------------------------------

/** Junta a página seguinte no fim da lista, sem repetir post (a lista pode ter ganho posts novos no topo) */
export function juntarNoFim(atuais: ItemDoFeed[], novos: ItemDoFeed[]): ItemDoFeed[] {
  const vistos = new Set(atuais.map((i) => i.chave))
  return [...atuais, ...novos.filter((i) => !vistos.has(i.chave))]
}

/**
 * Junta a primeira página buscada de novo (botão "Novos posts") com o que já estava carregado.
 * Se ela não encosta na lista atual (chegaram mais posts do que cabem numa página), a lista
 * recomeça dela, para não ficar um buraco no meio; `recomecou` avisa para trocar o cursor.
 */
export function juntarNoTopo(atuais: ItemDoFeed[], primeira: ItemDoFeed[]): { itens: ItemDoFeed[]; recomecou: boolean } {
  const chavesDaPrimeira = new Set(primeira.map((i) => i.chave))
  const encosta = atuais.length === 0 || atuais.some((i) => chavesDaPrimeira.has(i.chave))
  if (!encosta) return { itens: primeira, recomecou: true }
  return { itens: [...primeira, ...atuais.filter((i) => !chavesDaPrimeira.has(i.chave))], recomecou: false }
}

/** Quantos posts da amostra ainda não estão na lista e são mais novos que o primeiro dela */
export function contarNovos(atuais: ItemDoFeed[], amostra: ItemDoFeed[]): number {
  const vistos = new Set(atuais.map((i) => i.chave))
  const maisNovo = atuais[0] ? new Date(atuais[0].publicadoEm).getTime() : 0
  return amostra.filter((i) => !vistos.has(i.chave) && new Date(i.publicadoEm).getTime() >= maisNovo).length
}
