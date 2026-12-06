import { test, expect, visitar } from "./support/test"
import type { Persona } from "./support/personas"

// Todas as telas do menu de cada persona abrem sem erro de JavaScript nem resposta 5xx
// (o fixture `abrirComo` reprova o teste nesses casos).
const TELAS: Partial<Record<Persona, string[]>> = {
  admin: ["/admin", "/admin/schools", "/admin/schools/new", "/admin/users", "/admin/settings"],
  secretaria: [
    "/secretary",
    "/secretary/calendar",
    "/secretary/students",
    "/secretary/students/novo",
    "/secretary/students/import",
    "/secretary/teachers",
    "/secretary/teachers/novo",
    "/secretary/teachers/import",
    "/secretary/classes",
    "/secretary/communication",
  ],
  professora: ["/teacher", "/teacher/activities", "/teacher/calendar", "/teacher/students", "/teacher/classes", "/teacher/communication"],
  pai: ["/parents", "/parents/activities", "/parents/calendar", "/parents/children", "/parents/messages"],
}

for (const [persona, telas] of Object.entries(TELAS) as [Persona, string[]][]) {
  test(`${persona} abre todas as telas do menu`, async ({ abrirComo }) => {
    test.setTimeout(240_000)
    const page = await abrirComo(persona)
    for (const tela of telas) {
      await test.step(tela, async () => {
        const resposta = await visitar(page, tela)
        expect.soft(resposta?.status(), `status de ${tela}`).toBeLessThan(400)
        await expect.soft(page, `${tela} não pode redirecionar`).toHaveURL(new RegExp(`${tela}$`))
      })
    }
  })
}

test("item 5 do QA: o painel do responsável só tem links para telas que existem", async ({ abrirComo }) => {
  test.fail(true, "Bug conhecido: o painel fixo aponta para /parents/grades e /student/schedule. Tire esta linha quando o item 5 for corrigido.")
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents")
  const links = await pai.locator("a[href^='/']").evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!))])
  const quebrados: string[] = []
  for (const link of links) {
    const resposta = await pai.request.get(link)
    if (resposta.status() >= 400) quebrados.push(`${link} (${resposta.status()})`)
  }
  expect(quebrados).toEqual([])
})

test.describe("no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("responsável abre um comunicado e navega pelo menu lateral", async ({ abrirComo }) => {
    const pai = await abrirComo("pai")
    await visitar(pai, "/parents/messages")
    await pai.getByText("Passeio ao Zoológico — 1º ano A").first().click()
    await expect(pai.getByPlaceholder("Digite sua resposta...")).toBeVisible()

    await visitar(pai, "/parents/messages")
    await pai.getByRole("button", { name: "Toggle Sidebar" }).first().click()
    await pai.getByRole("link", { name: "Agenda" }).click()
    await expect(pai).toHaveURL(/\/parents\/activities$/)
  })
})
