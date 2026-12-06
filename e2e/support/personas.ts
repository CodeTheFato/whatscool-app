import type { Page } from "@playwright/test"

// Contas criadas por prisma/seed.ts (admin) e prisma/seed-demo.ts (as demais).
export const PERSONAS = {
  admin: { email: "admin@whatschool.com.br", senha: "admin123", inicio: "/admin" },
  secretaria: { email: "secretaria@demo.whatschool.com", senha: "demo123", inicio: "/secretary" },
  professora: { email: "professora@demo.whatschool.com", senha: "demo123", inicio: "/teacher" },
  // Marcos Oliveira: pai do Lucas (1º ano A) e da Sofia (2º ano B)
  pai: { email: "pai@demo.whatschool.com", senha: "demo123", inicio: "/parents" },
  // Bruno Costa: pai da Laura (1º ano A)
  paiDaLaura: { email: "bruno@demo.whatschool.com", senha: "demo123", inicio: "/parents" },
} as const

export type Persona = keyof typeof PERSONAS

export const arquivoDeSessao = (persona: Persona) => `e2e/.auth/${persona}.json`

export async function entrar(page: Page, email: string, senha: string) {
  await page.goto("/login")
  await page.locator("#email").fill(email)
  await page.locator("#password").fill(senha)
  await page.locator("button[type=submit]").click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
}
