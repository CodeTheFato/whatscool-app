import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"

// Limite de tentativas guardado no Postgres (tabela login_attempts), sem serviço novo.
// Cada regra conta os registros da chave dentro da janela.
export interface Regra {
  chave: string
  maximo: number
  janelaMs: number
}

export const MINUTO = 60_000
export const HORA = 60 * MINUTO

export async function excedeu(regra: Regra): Promise<boolean> {
  const desde = new Date(Date.now() - regra.janelaMs)
  const total = await prisma.loginAttempt.count({ where: { key: regra.chave, createdAt: { gte: desde } } })
  return total >= regra.maximo
}

// Recusa com 429 se alguma regra estourou; a mensagem não diz qual (nem se a conta existe).
export async function exigirDentroDoLimite(regras: Regra[], mensagem = "Muitas tentativas. Espere alguns minutos e tente de novo.") {
  for (const regra of regras) {
    if (await excedeu(regra)) throw new ApiError(429, mensagem)
  }
}

export async function registrarTentativa(...chaves: string[]) {
  if (chaves.length === 0) return
  await prisma.loginAttempt.createMany({ data: chaves.map((key) => ({ key })) })
  // Limpeza oportunista: nenhuma regra olha mais de 1 dia para trás
  if (Math.random() < 0.02) {
    await prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * HORA) } } }).catch(() => {})
  }
}

export async function limparTentativas(chave: string) {
  await prisma.loginAttempt.deleteMany({ where: { key: chave } })
}

// IP de quem chama, pelo cabeçalho da Vercel. Sem ele (desenvolvimento), um valor fixo.
export function ipDaRequisicao(headers: Headers | Record<string, string | string[] | undefined> | undefined): string {
  if (!headers) return "local"
  const ler = (nome: string): string | undefined => {
    if (headers instanceof Headers) return headers.get(nome) ?? undefined
    const valor = headers[nome]
    return Array.isArray(valor) ? valor[0] : valor
  }
  return (ler("x-forwarded-for") ?? ler("x-real-ip") ?? "local").split(",")[0].trim()
}
