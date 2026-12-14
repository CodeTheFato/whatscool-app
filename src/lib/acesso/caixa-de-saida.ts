import { mkdir, writeFile } from "fs/promises"
import { join } from "path"
import { randomBytes } from "crypto"

// Caixa de saída de desenvolvimento e dos testes e2e: sem Resend ou Meta configurados, a mensagem
// (com o link ou o código) vai para um arquivo em AUTH_OUTBOX_DIR, e nunca para o log.
// Na Vercel ela não existe, mesmo com a variável definida.
export interface RegistroDeSaida {
  canal: "EMAIL" | "WHATSAPP"
  para: string
  tipo: string
  assunto?: string
  link?: string
  codigo?: string
}

export function caixaDeSaidaLigada(): boolean {
  return Boolean(process.env.AUTH_OUTBOX_DIR) && !process.env.VERCEL
}

export async function gravarNaCaixaDeSaida(registro: RegistroDeSaida): Promise<boolean> {
  const pasta = process.env.AUTH_OUTBOX_DIR
  if (!pasta || process.env.VERCEL) return false
  await mkdir(pasta, { recursive: true })
  const nome = `${Date.now()}-${randomBytes(3).toString("hex")}.json`
  await writeFile(join(pasta, nome), JSON.stringify({ ...registro, em: new Date().toISOString() }, null, 2))
  return true
}
