import { test, expect, visitar } from "./support/test"
import type { Persona } from "./support/personas"

// Todas as telas do menu de cada persona abrem sem erro de JavaScript nem resposta 5xx
// (o fixture `abrirComo` reprova o teste nesses casos).
const TELAS: Partial<Record<Persona, string[]>> = {
  admin: ["/admin", "/admin/schools", "/admin/schools/new", "/admin/users", "/admin/ia"],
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
    "/secretary/ia",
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

// Itens 5, 6, 10 e 12 do QA: os painéis eram fixos, com dados inventados e links para telas que não existem.
const PAINEIS: [Persona, string, RegExp][] = [
  ["pai", "/parents", /Olá, Marcos!/],
  ["secretaria", "/secretary", /Painel da Secretaria/],
  ["professora", "/teacher", /^Olá, /],
  ["admin", "/admin", /Painel da plataforma/],
]

for (const [persona, painel, titulo] of PAINEIS) {
  test(`painel de ${persona} tem dados reais e só links para telas que existem`, async ({ abrirComo }) => {
    const page = await abrirComo(persona)
    await visitar(page, painel)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(titulo)
    const links = await page.locator("main a[href^='/']").evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!))])
    expect(links.length).toBeGreaterThan(0)
    const quebrados: string[] = []
    for (const link of links) {
      const resposta = await page.request.get(link)
      if (resposta.status() >= 400) quebrados.push(`${link} (${resposta.status()})`)
    }
    expect(quebrados).toEqual([])
  })
}

test("painel do responsável mostra os filhos dele e nenhum dado inventado", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents")
  // Marcos é pai do Lucas (1º ano A) e da Sofia (2º ano B) no seed demo
  await expect(pai.getByText("Lucas", { exact: false }).first()).toBeVisible()
  await expect(pai.getByText("Sofia", { exact: false }).first()).toBeVisible()
  for (const inventado of ["Bem-vinda, Ana", "Julia Costa", "Frequência"]) {
    await expect(pai.getByText(inventado)).toHaveCount(0)
  }

  await visitar(pai, "/parents/children")
  await expect(pai.getByRole("heading", { level: 1 })).toHaveText("Filhos")
  await expect(pai.getByText("1º ano A").first()).toBeVisible()
  await expect(pai.getByText("2º ano B").first()).toBeVisible()
})

test("painel da secretaria conta o que existe na escola", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary")
  const corpo = await (await secretaria.request.get("/api/classes")).json()
  const turmas: unknown[] = Array.isArray(corpo) ? corpo : corpo.classes
  const cartaoDeTurmas = secretaria.locator("main").getByRole("link", { name: /^Turmas/ })
  await expect(cartaoDeTurmas).toContainText(String(turmas.length))
  for (const inventado of ["324", "520", "Autorizações", "João Pedro Costa"]) {
    await expect(secretaria.getByText(inventado)).toHaveCount(0)
  }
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
