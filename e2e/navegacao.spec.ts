import type { Page } from "@playwright/test"
import { test, expect, visitar } from "./support/test"
import type { Persona } from "./support/personas"

// O indicador do `next dev` fica no canto de baixo à esquerda, em cima do primeiro item da barra inferior.
// Ele não existe no build de produção (o CI roda `next start`); aqui sai da frente antes dos cliques na barra.
async function tirarIndicadorDoNext(page: Page) {
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((indicador) => indicador.remove()))
}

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
    "/secretary/acompanhamento",
    "/secretary/ia",
  ],
  professora: [
    "/teacher",
    "/teacher/activities",
    "/teacher/calendar",
    "/teacher/students",
    "/teacher/classes",
    "/teacher/communication",
    "/teacher/acompanhamento",
  ],
  pai: ["/parents", "/parents/calendar", "/parents/children", "/parents/messages"],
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
  ["pai", "/parents", /^(Bom dia|Boa tarde|Boa noite), Marcos$/],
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
  // Os números inventados eram cartões inteiros: texto exato, para um título de teste com "520" no meio
  // (os sufixos únicos de marca()) não reprovar à toa
  for (const inventado of ["324", "520"]) {
    await expect(secretaria.getByText(inventado, { exact: true })).toHaveCount(0)
  }
  for (const inventado of ["Autorizações", "João Pedro Costa"]) {
    await expect(secretaria.getByText(inventado)).toHaveCount(0)
  }
})

// Contadores do menu: só números reais (GET /api/menu/contadores usa as mesmas consultas do sino e dos convites)
test("os contadores do menu batem com os não lidos e os convites de verdade", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents")
  const naoLidos = await (await pai.request.get("/api/chat/conversations/badges")).json()
  const menuDoPai = pai.getByRole("navigation", { name: "Menu principal" })
  const mensagens = naoLidos.chatUnreadCount + naoLidos.announcementUnreadCount
  await expect(menuDoPai.getByRole("link", { name: /^Conversas/ })).toHaveAccessibleName(
    mensagens > 0 ? `Conversas, ${mensagens} ${mensagens === 1 ? "não lida" : "não lidas"}` : "Conversas",
  )
  // A antiga Agenda virou o feed do Início (lições são um filtro dele): não há mais item nem contador dela
  await expect(menuDoPai.getByRole("link", { name: /^(Agenda|Atividades)/ })).toHaveCount(0)

  // Convites: o mesmo número do cartão "Aguardando envio" do painel de convites
  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary")
  const { resumo } = await (await secretaria.request.get("/api/convites")).json()
  const convites = secretaria.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: /^Convites/ })
  const aguardando = resumo.aguardandoEnvio
  await expect(convites).toHaveAccessibleName(
    aguardando > 0
      ? `Convites, ${aguardando} ${aguardando === 1 ? "pessoa aguardando convite" : "pessoas aguardando convite"}`
      : "Convites",
  )

  // O admin da plataforma não tem contadores de escola
  const admin = await abrirComo("admin")
  const doAdmin = await (await admin.request.get("/api/menu/contadores")).json()
  expect(doAdmin).toEqual({ mensagens: 0, atividades: 0, convites: 0, notificacoes: 0 })
})

test("o menu lateral recolhe para os ícones, lembra a escolha e expande de novo", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary/students")
  const menu = secretaria.locator("[data-slot=sidebar]")
  const trilho = secretaria.locator("[data-slot=sidebar-container]")
  const alunos = secretaria.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Alunos" })
  await expect(menu).toHaveAttribute("data-state", "expanded")
  await expect(alunos).toHaveAttribute("aria-current", "page")
  await expect(secretaria.locator("[aria-current=page]")).toHaveCount(1)

  await secretaria.locator("header").getByRole("button", { name: "Recolher menu" }).click()
  await expect(menu).toHaveAttribute("data-state", "collapsed")
  await expect.poll(async () => (await trilho.boundingBox())?.width).toBeLessThan(64)
  // Recolhido, cada item continua clicável pelo ícone e com o nome acessível
  await alunos.hover()
  await expect(secretaria.getByRole("tooltip", { name: "Alunos" })).toBeVisible()

  // A escolha fica gravada: abrindo outra tela do zero, o menu já vem recolhido do servidor
  await visitar(secretaria, "/secretary/classes")
  await expect(menu).toHaveAttribute("data-state", "collapsed")
  await secretaria.getByRole("navigation", { name: "Menu principal" }).getByRole("link", { name: "Professores" }).click()
  await expect(secretaria).toHaveURL(/\/secretary\/teachers$/)

  await secretaria.locator("header").getByRole("button", { name: "Expandir menu" }).click()
  await expect(menu).toHaveAttribute("data-state", "expanded")
  await expect.poll(async () => (await trilho.boundingBox())?.width).toBeGreaterThan(200)
})

test.describe("no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("responsável abre um comunicado e navega pela barra inferior", async ({ abrirComo }) => {
    const pai = await abrirComo("pai")
    await visitar(pai, "/parents/messages")
    await pai.getByText("Passeio ao Zoológico — 1º ano A").first().click()
    await expect(pai.getByPlaceholder("Digite sua resposta...")).toBeVisible()

    await visitar(pai, "/parents")
    await tirarIndicadorDoNext(pai)
    const barra = pai.getByRole("navigation", { name: "Navegação principal" })
    await expect(barra).toBeVisible()
    // No celular o responsável navega só pela barra: não há botão de menu lateral
    await expect(pai.getByRole("button", { name: "Abrir menu" })).toBeHidden()
    await expect(barra.getByRole("link", { name: /^Início/ })).toHaveAttribute("aria-current", "page")

    const telas: [string, string][] = [
      ["Calendário", "/parents/calendar"],
      ["Conversas", "/parents/messages"],
      ["Filhos", "/parents/children"],
      ["Início", "/parents"],
    ]
    for (const [nome, rota] of telas) {
      await test.step(nome, async () => {
        const item = barra.getByRole("link", { name: new RegExp(`^${nome}`) })
        await item.click()
        await expect(pai).toHaveURL(new RegExp(`${rota}$`))
        await expect(item).toHaveAttribute("aria-current", "page")
        await expect(barra.locator("[aria-current=page]")).toHaveCount(1)
      })
    }

    // Presa ao pé da tela; a bolha do chat fica acima dela, e o fim da página não some atrás das duas
    const caixaDaBarra = (await barra.boundingBox())!
    expect(Math.round(caixaDaBarra.y + caixaDaBarra.height)).toBe(844)
    const bolha = pai.getByRole("button", { name: "Abrir mensagens" })
    await expect(bolha).toBeVisible()
    const caixaDaBolha = (await bolha.boundingBox())!
    expect(caixaDaBolha.y + caixaDaBolha.height).toBeLessThanOrEqual(caixaDaBarra.y)
    const espacoNoPe = await pai.locator("main#conteudo").evaluate((main) => parseFloat(getComputedStyle(main).paddingBottom))
    expect(espacoNoPe).toBeGreaterThanOrEqual(844 - caixaDaBolha.y)
  })

  test("professora usa a barra inferior e abre o resto do menu em Mais", async ({ abrirComo }) => {
    const professora = await abrirComo("professora")
    await visitar(professora, "/teacher")
    await tirarIndicadorDoNext(professora)
    const barra = professora.getByRole("navigation", { name: "Navegação principal" })
    await expect(barra.getByRole("link", { name: /^Início/ })).toHaveAttribute("aria-current", "page")

    await barra.getByRole("link", { name: /^Agenda/ }).click()
    await expect(professora).toHaveURL(/\/teacher\/activities$/)

    const mais = barra.getByRole("button", { name: /^Mais/ })
    await mais.click()
    const gaveta = professora.getByRole("dialog", { name: "Menu" })
    await expect(gaveta).toBeVisible()
    await gaveta.getByRole("link", { name: "Turmas" }).click()
    await expect(professora).toHaveURL(/\/teacher\/classes$/)
    await expect(gaveta).toBeHidden()
    // Turmas não está na barra: o "Mais" fica marcado e nenhum link da barra
    await expect(mais).toHaveAttribute("data-ativo", "true")
    await expect(barra.locator("[aria-current=page]")).toHaveCount(0)
  })

  test("secretaria não tem barra inferior e abre o menu pelo botão do cabeçalho", async ({ abrirComo }) => {
    const secretaria = await abrirComo("secretaria")
    await visitar(secretaria, "/secretary")
    await expect(secretaria.getByRole("navigation", { name: "Navegação principal" })).toHaveCount(0)
    await secretaria.locator("header").getByRole("button", { name: "Abrir menu" }).click()
    const gaveta = secretaria.getByRole("dialog", { name: "Menu" })
    await gaveta.getByRole("link", { name: /^Convites/ }).click()
    await expect(secretaria).toHaveURL(/\/secretary\/convites$/)
    await expect(gaveta).toBeHidden()
  })
})
