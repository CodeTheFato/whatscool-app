// Para onde a pessoa vai depois de entrar. Quem abriu um link da plataforma sem estar logado (o
// link do WhatsApp para um post, por exemplo) chega ao /login com ?callbackUrl=<caminho> (src/proxy.ts)
// e volta para ele. Só vale caminho deste site e dentro da área da pessoa; senão, o início dela.
export function destinoDepoisDoLogin(inicio: string, callbackUrl: string | null | undefined): string {
  if (!callbackUrl) return inicio
  // Nada de "//outro.site", "https://..." ou "/\outro.site": só caminho relativo a este site
  if (!callbackUrl.startsWith("/") || callbackUrl.startsWith("//") || callbackUrl.includes("\\")) return inicio
  const caminho = callbackUrl.split(/[?#]/)[0]
  if (caminho !== inicio && !caminho.startsWith(`${inicio}/`)) return inicio
  return callbackUrl
}
