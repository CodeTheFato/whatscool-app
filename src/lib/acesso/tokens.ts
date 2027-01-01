import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto"

// Links de convite e de nova senha: 32 bytes aleatórios no link, só o sha256 no banco.
export function gerarToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url")
  return { token, hash: hashDoToken(token) }
}

export function hashDoToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

// Código de 6 dígitos. Como 6 dígitos se descobrem testando todos, o hash leva a chave do app
// (HMAC com NEXTAUTH_SECRET) e o destino: um vazamento do banco não revela o código.
export function gerarCodigo(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0")
}

function chaveDoApp(): string {
  const chave = process.env.NEXTAUTH_SECRET
  if (!chave) throw new Error("NEXTAUTH_SECRET não está definido")
  return chave
}

export function hashDoCodigo(destino: string, codigo: string): string {
  return createHmac("sha256", chaveDoApp()).update(`${destino}:${codigo}`).digest("hex")
}

export function codigoConfere(destino: string, codigo: string, hashGuardado: string): boolean {
  const limpo = codigo.replace(/\D/g, "")
  if (limpo.length !== 6) return false
  const a = Buffer.from(hashDoCodigo(destino, limpo), "hex")
  const b = Buffer.from(hashGuardado, "hex")
  return a.length === b.length && timingSafeEqual(a, b)
}

// Valor do cookie de aparelho: aleatório, guardado no banco só como hash.
export function gerarIdDeAparelho(): string {
  return randomBytes(24).toString("base64url")
}
