// Regras puras da navegação (sem React), usadas pelo menu lateral, pela barra inferior e pelo cabeçalho.

/**
 * Qual endereço do menu corresponde à tela aberta: o mais longo que contém a rota atual,
 * e assim "/secretary/students/novo" acende "Alunos".
 * O `inicio` do papel ("/parents") só acende na própria tela: todas as telas ficam abaixo dele,
 * e uma tela fora da lista (Turmas, na barra inferior da professora) não pode acender o início.
 */
export function hrefAtivo(pathname: string, hrefs: readonly string[], inicio?: string): string | null {
  let melhor: string | null = null
  for (const href of hrefs) {
    const casa = pathname === href || (href !== inicio && pathname.startsWith(`${href}/`))
    if (casa && (melhor === null || href.length > melhor.length)) melhor = href
  }
  // A página de um post do feed (o link do WhatsApp) é parte do Início
  if (melhor === null && inicio && hrefs.includes(inicio) && pathname.startsWith(`${inicio}/post/`)) return inicio
  return melhor
}

// Nome das telas de dentro de uma seção, pelo último trecho do endereço
const TELAS_DE_DENTRO: Record<string, string> = {
  novo: "Novo cadastro",
  new: "Novo cadastro",
  import: "Importação",
}

/** O que a tela de dentro faz ("Novo cadastro", "Importação", "Detalhes"), ou null na própria seção. */
export function telaDeDentro(pathname: string, hrefDaSecao: string): string | null {
  if (pathname === hrefDaSecao || !pathname.startsWith(`${hrefDaSecao}/`)) return null
  const ultimo = pathname.slice(hrefDaSecao.length + 1).split("/").filter(Boolean).at(-1)
  if (!ultimo) return null
  return TELAS_DE_DENTRO[ultimo] ?? "Detalhes"
}

/** Número para um contador pequeno: acima de 99 vira "99+". */
export function numeroDoContador(total: number): string {
  return total > 99 ? "99+" : String(total)
}

/** Iniciais para o avatar: primeira letra do primeiro e do último nome. */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return "?"
  const primeira = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ""
  return (primeira + ultima).toLocaleUpperCase("pt-BR")
}
