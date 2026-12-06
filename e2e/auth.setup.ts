import { test as setup, expect } from "@playwright/test"
import { PERSONAS, arquivoDeSessao, entrar, type Persona } from "./support/personas"

// Faz login uma vez por persona e guarda a sessão para os outros testes.
for (const persona of Object.keys(PERSONAS) as Persona[]) {
  setup(`login: ${persona}`, async ({ page }) => {
    const { email, senha, inicio } = PERSONAS[persona]
    await entrar(page, email, senha)
    await expect(page).toHaveURL(new RegExp(`${inicio}$`))
    await page.context().storageState({ path: arquivoDeSessao(persona) })
  })
}
