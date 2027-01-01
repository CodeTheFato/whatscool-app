import { normalizePhoneToInternational } from "@/lib/utils/masks"

// Por onde o código ou o convite chega: celular (WhatsApp) ou e-mail.
export type Destino = { canal: "WHATSAPP"; valor: string } | { canal: "EMAIL"; valor: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase()
}

// Celular brasileiro com DDD: 10 ou 11 dígitos, com ou sem o 55 na frente.
export function normalizarCelular(valor: string): string | null {
  const digitos = valor.replace(/\D/g, "")
  if (digitos.length < 10) return null
  const internacional = normalizePhoneToInternational(digitos)
  return /^55\d{10,11}$/.test(internacional) ? internacional : null
}

// O responsável digita o celular ou, sem WhatsApp, o e-mail.
export function lerDestino(entrada: string): Destino | null {
  const texto = entrada.trim()
  if (texto.includes("@")) {
    const email = normalizarEmail(texto)
    return EMAIL.test(email) ? { canal: "EMAIL", valor: email } : null
  }
  const celular = normalizarCelular(texto)
  return celular ? { canal: "WHATSAPP", valor: celular } : null
}

// Para mostrar na tela sem expor o contato inteiro: "(11) •••••-4321" e "ma•••@gmail.com".
export function mascararCelular(celular: string): string {
  const digitos = celular.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "")
  if (digitos.length < 10) return "•••"
  return `(${digitos.slice(0, 2)}) •••••-${digitos.slice(-4)}`
}

export function mascararEmail(email: string): string {
  const [nome, dominio] = email.split("@")
  if (!dominio) return "•••"
  return `${nome.slice(0, 2)}•••@${dominio}`
}

export function mascararDestino(destino: Destino): string {
  return destino.canal === "WHATSAPP" ? mascararCelular(destino.valor) : mascararEmail(destino.valor)
}
