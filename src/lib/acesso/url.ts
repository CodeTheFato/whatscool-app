// Endereço público do app, para os links dos convites e e-mails.
export function urlDoApp(caminho: string): string {
  const base = (process.env.APP_URL || process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "")
  return `${base}${caminho.startsWith("/") ? caminho : `/${caminho}`}`
}
