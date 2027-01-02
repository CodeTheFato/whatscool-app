import type { APIRequestContext, Page } from "@playwright/test"
import { test, expect, marca, esperarEnvio, visitar } from "./support/test"
import { PERSONAS } from "./support/personas"

// O feed do responsável (Início): "Precisa de você", ciente, reações, presença, rolagem contínua,
// a página do post (link do WhatsApp) e o celular. A API está em feed-api.spec.ts.

const SAUDACAO_DO_PAI = /^(Bom dia|Boa tarde|Boa noite), Marcos$/
const emUmaSemana = () => new Date(Date.now() + 7 * 24 * 3_600_000).toISOString()

async function idDaTurma(page: Page, nome: string) {
  const corpo = await (await page.request.get("/api/classes")).json()
  const turmas: { id: string; name: string }[] = Array.isArray(corpo) ? corpo : corpo.classes
  const turma = turmas.find((t) => t.name === nome)
  expect(turma, `turma ${nome} no seed demo`).toBeTruthy()
  return turma!.id
}

// A secretaria publica um comunicado para o 1º ano A (turma do Lucas, filho do Marcos)
async function publicar(secretaria: Page, dados: Record<string, unknown>) {
  const resposta = await secretaria.request.post("/api/announcements", {
    data: {
      audienceType: "CLASS",
      classId: await idDaTurma(secretaria, "1º ano A"),
      category: "AVISOS",
      content: "Comunicado do teste automatizado do feed.\nSegunda linha do texto.",
      ...dados,
    },
  })
  expect(resposta.status(), await resposta.text()).toBe(201)
  return (await resposta.json()).announcement.id as string
}

async function itemDoFeed(request: APIRequestContext, id: string) {
  return (await request.get(`/api/feed/comunicado/${id}`)).json()
}

// Linha do "Precisa de você" que leva ao post (abre o "Ver mais" quando ela está entre as escondidas)
async function linhaDoPrecisa(pai: Page, titulo: string) {
  const bloco = pai.getByRole("region", { name: /^Precisa de você/ })
  await expect(bloco).toBeVisible()
  const verMais = bloco.getByRole("button", { name: /^Ver mais/ })
  if (await verMais.isVisible()) await verMais.click()
  return bloco.getByRole("button", { name: new RegExp(titulo) })
}

// O indicador do `next dev` fica no canto de baixo, em cima da barra inferior; não existe no build de produção
async function tirarIndicadorDoNext(page: Page) {
  await page.evaluate(() => document.querySelectorAll("nextjs-portal").forEach((indicador) => indicador.remove()))
}

test("responsável vê o feed e o Precisa de você; o ciente dado sai do bloco", async ({ abrirComo }) => {
  const titulo = `E2E ciente ${marca()}`
  const secretaria = await abrirComo("secretaria")
  const id = await publicar(secretaria, { title: titulo, requiresConfirmation: true })

  const pai = await abrirComo("pai")
  await visitar(pai, "/parents")
  await expect(pai.getByRole("heading", { level: 1 })).toHaveText(SAUDACAO_DO_PAI)
  await expect(pai.getByRole("feed")).toBeVisible()
  const bloco = pai.getByRole("region", { name: /^Precisa de você/ })

  // A linha leva ao post: rola até ele e o post ganha o foco
  const linha = await linhaDoPrecisa(pai, titulo)
  await expect(linha).toContainText("Dê ciente")
  await linha.click()
  const cartao = pai.getByRole("article", { name: titulo })
  await expect(cartao).toBeFocused()
  await expect(cartao).toContainText("Segunda linha do texto.")
  await expect(cartao).toContainText("Lucas")

  const [resposta] = await Promise.all([
    esperarEnvio(pai, `/api/feed/comunicado/${id}/ciente`),
    cartao.getByRole("button", { name: "Estou ciente" }).click(),
  ])
  expect(resposta.status(), await resposta.text()).toBe(200)
  await expect(cartao).toContainText("Você deu ciente")
  await expect(cartao.getByRole("button", { name: "Estou ciente" })).toHaveCount(0)
  await expect(bloco.getByRole("button", { name: new RegExp(titulo) })).toHaveCount(0)

  // Vale também depois de recarregar (o servidor gravou)
  await visitar(pai, "/parents")
  await expect(pai.getByRole("article", { name: titulo })).toContainText("Você deu ciente")
  await expect(pai.getByRole("region", { name: /^Precisa de você/ }).getByText(titulo)).toHaveCount(0)
})

test("responsável reage, troca e tira a reação, e o post visto fica lido", async ({ abrirComo }) => {
  const titulo = `E2E reação na tela ${marca()}`
  const secretaria = await abrirComo("secretaria")
  const id = await publicar(secretaria, { title: titulo })

  const pai = await abrirComo("pai")
  // O post novo está no topo: visível por um segundo, ele é marcado como lido
  const lido = esperarEnvio(pai, `/api/feed/comunicado/${id}/lido`)
  await visitar(pai, "/parents")
  expect((await lido).status()).toBe(200)
  expect((await itemDoFeed(pai.request, id)).lido).toBe(true)

  const cartao = pai.getByRole("article", { name: titulo })
  const contagem = cartao.getByRole("status", { name: /reaç/ })
  await expect(contagem).toHaveAccessibleName("Nenhuma reação")

  // Um toque: coração
  const curtir = cartao.getByRole("button", { name: "Curtir" })
  let [resposta] = await Promise.all([esperarEnvio(pai, `/api/feed/comunicado/${id}/reacao`, "PUT"), curtir.click()])
  expect(resposta.status(), await resposta.text()).toBe(200)
  await expect(cartao.getByRole("button", { name: "Amei" })).toHaveAttribute("aria-pressed", "true")
  await expect(contagem).toHaveAccessibleName("1 reação")

  // Troca pelas opções (o botão ao lado abre; o teclado chega a elas)
  await cartao.getByRole("button", { name: "Mais reações" }).click()
  const opcoes = pai.getByRole("group", { name: "Reações" })
  await expect(opcoes.getByRole("button", { name: "Amei" })).toBeFocused()
  await expect(opcoes.getByRole("button")).toHaveCount(5)
  ;[resposta] = await Promise.all([
    esperarEnvio(pai, `/api/feed/comunicado/${id}/reacao`, "PUT"),
    opcoes.getByRole("button", { name: "Palmas" }).click(),
  ])
  expect(resposta.status()).toBe(200)
  await expect(opcoes).toBeHidden()
  await expect(cartao.getByRole("button", { name: "Palmas" })).toHaveAttribute("aria-pressed", "true")
  await expect(contagem).toHaveAccessibleName("1 reação")
  expect((await itemDoFeed(pai.request, id)).reacoes).toEqual(expect.objectContaining({ minha: "PALMAS", total: 1 }))

  // Outro toque tira a reação
  ;[resposta] = await Promise.all([
    esperarEnvio(pai, `/api/feed/comunicado/${id}/reacao`, "DELETE"),
    cartao.getByRole("button", { name: "Palmas" }).click(),
  ])
  expect(resposta.status()).toBe(200)
  await expect(cartao.getByRole("button", { name: "Curtir" })).toHaveAttribute("aria-pressed", "false")
  await expect(contagem).toHaveAccessibleName("Nenhuma reação")
  expect((await itemDoFeed(pai.request, id)).reacoes).toEqual(expect.objectContaining({ minha: null, total: 0 }))
})

test("responsável confirma a presença de um filho com 3 pessoas e depois muda para Não vou", async ({ abrirComo }) => {
  const titulo = `E2E presença na tela ${marca()}`
  const secretaria = await abrirComo("secretaria")
  const id = await publicar(secretaria, { title: titulo, pedePresenca: true, prazoDaPresenca: emUmaSemana() })
  const url = `/api/feed/comunicado/${id}/presenca`

  const pai = await abrirComo("pai")
  await visitar(pai, "/parents")
  const bloco = pai.getByRole("region", { name: /^Precisa de você/ })
  await expect(await linhaDoPrecisa(pai, titulo)).toContainText("Confirme a presença de Lucas")

  const cartao = pai.getByRole("article", { name: titulo })
  const presenca = cartao.getByRole("region", { name: "Confirmação de presença" })
  await expect(presenca).toContainText("Responda até")
  // Só o Lucas é do 1º ano A
  await expect(presenca.getByRole("group")).toHaveCount(1)
  const doLucas = presenca.getByRole("group", { name: "Presença de Lucas" })
  await expect(presenca).toContainText("Ainda sem resposta")

  let [resposta] = await Promise.all([esperarEnvio(pai, url, "PUT"), doLucas.getByRole("button", { name: "Vou", exact: true }).click()])
  expect(resposta.status(), await resposta.text()).toBe(200)
  expect(resposta.request().postDataJSON()).toEqual(expect.objectContaining({ resposta: "VOU", pessoas: 1 }))
  await expect(doLucas.getByRole("button", { name: "Vou", exact: true })).toHaveAttribute("aria-pressed", "true")
  // Todos os filhos que recebem responderam: sai do Precisa de você
  await expect(bloco.getByRole("button", { name: new RegExp(titulo) })).toHaveCount(0)

  // Mais duas pessoas: vai uma vez só, depois da pausa
  const tresPessoas = pai.waitForResponse(
    (r) => new URL(r.url()).pathname === url && r.request().method() === "PUT" && r.request().postDataJSON()?.pessoas === 3,
  )
  const mais = presenca.getByRole("button", { name: "Mais uma pessoa" })
  await mais.click()
  await mais.click()
  await expect(presenca.getByRole("status", { name: /Pessoas que vão com Lucas/ })).toHaveText("3")
  expect((await tresPessoas).status()).toBe(200)
  await expect(presenca).toContainText("Vai · 3 pessoas")
  let item = await itemDoFeed(pai.request, id)
  expect(item.presenca.respostas).toEqual([expect.objectContaining({ aluno: "Lucas Oliveira", resposta: "VOU", pessoas: 3 })])

  ;[resposta] = await Promise.all([esperarEnvio(pai, url, "PUT"), doLucas.getByRole("button", { name: "Não vou" }).click()])
  expect(resposta.status()).toBe(200)
  await expect(doLucas.getByRole("button", { name: "Não vou" })).toHaveAttribute("aria-pressed", "true")
  await expect(doLucas.getByRole("button", { name: "Vou", exact: true })).toHaveAttribute("aria-pressed", "false")
  await expect(presenca).toContainText("Não vai")
  await expect(presenca.getByRole("button", { name: "Mais uma pessoa" })).toHaveCount(0)
  item = await itemDoFeed(pai.request, id)
  expect(item.presenca.respostas).toEqual([expect.objectContaining({ resposta: "NAO_VOU", pessoas: 0 })])
})

test("a rolagem contínua traz a página seguinte do feed", async ({ abrirComo }) => {
  test.setTimeout(150_000)
  const pai = await abrirComo("pai")
  const { itens } = await (await pai.request.get("/api/feed?limite=22")).json()
  // Pelo menos 22 posts para o Marcos: a primeira página tem 20
  const faltam = Math.max(0, 22 - itens.length)
  if (faltam > 0) {
    const secretaria = await abrirComo("secretaria")
    const lote = marca()
    for (let i = 0; i < faltam; i++) await publicar(secretaria, { title: `E2E rolagem ${lote} ${i + 1}` })
  }

  await visitar(pai, "/parents")
  const cartoes = pai.getByRole("article")
  await expect(cartoes).toHaveCount(20)
  const segundaPagina = pai.waitForResponse((r) => {
    const endereco = new URL(r.url())
    return endereco.pathname === "/api/feed" && endereco.searchParams.has("cursor")
  })
  await cartoes.nth(19).scrollIntoViewIfNeeded()
  expect((await segundaPagina).status()).toBe(200)
  await expect.poll(() => cartoes.count()).toBeGreaterThan(20)
  // Nenhum post repetido na lista
  const chaves = await pai.locator("article[data-chave]").evaluateAll((as) => as.map((a) => a.getAttribute("data-chave")))
  expect(new Set(chaves).size).toBe(chaves.length)
})

test("a página do post abre pelo link, também para quem ainda vai entrar", async ({ abrirComo }) => {
  const titulo = `E2E link do post ${marca()}`
  const secretaria = await abrirComo("secretaria")
  const id = await publicar(secretaria, { title: titulo })
  const caminho = `/parents/post/comunicado/${id}`

  // Logado: abre o post inteiro, com o caminho de volta, e marca como lido
  const pai = await abrirComo("pai")
  const lido = esperarEnvio(pai, `/api/feed/comunicado/${id}/lido`)
  await visitar(pai, caminho)
  await expect(pai.getByRole("heading", { level: 1 })).toHaveText(titulo)
  await expect(pai.getByRole("article", { name: titulo })).toContainText("Segunda linha do texto.")
  expect((await lido).status()).toBe(200)
  await pai.getByRole("link", { name: "Voltar para o início" }).click()
  await expect(pai).toHaveURL(/\/parents$/)

  // Sem login (o link do WhatsApp num aparelho novo): entra e volta para o post
  const anonimo = await abrirComo("anonimo")
  await anonimo.goto(caminho)
  await expect(anonimo).toHaveURL(new RegExp(`/login\\?callbackUrl=${encodeURIComponent(caminho).replace(/%2F/g, "(%2F|/)")}`))
  await anonimo.locator("#email").fill(PERSONAS.pai.email)
  await anonimo.locator("#password").fill(PERSONAS.pai.senha)
  await anonimo.locator("button[type=submit]").click()
  await expect(anonimo).toHaveURL(new RegExp(`${caminho}$`))
  await expect(anonimo.getByRole("heading", { level: 1 })).toHaveText(titulo)

  // Post que a família não vê (ou que não existe)
  await visitar(pai, "/parents/post/comunicado/nao-existe")
  await expect(pai.getByRole("heading", { name: "Este post não está disponível" })).toBeVisible()
})

test("a antiga agenda leva às lições do feed", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents/activities")
  await expect(pai).toHaveURL(/\/parents\?tipo=LICAO$/)
  await expect(pai.getByRole("group", { name: "Filtrar por tipo" }).getByRole("button", { name: "Lições" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  const cartoes = pai.getByRole("article")
  await expect(cartoes.first()).toBeVisible()
  for (const texto of await cartoes.allInnerTexts()) expect(texto).toContain("Lição")

  // Voltar a "Tudo" muda o endereço junto
  await pai.getByRole("group", { name: "Filtrar por tipo" }).getByRole("button", { name: "Tudo" }).click()
  await expect(pai).toHaveURL(/\/parents$/)
})

test.describe("no celular", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("o feed cabe na tela e convive com a barra inferior", async ({ abrirComo }) => {
    const pai = await abrirComo("pai")
    await visitar(pai, "/parents")
    await tirarIndicadorDoNext(pai)
    await expect(pai.getByRole("heading", { level: 1 })).toHaveText(SAUDACAO_DO_PAI)

    const barra = pai.getByRole("navigation", { name: "Navegação principal" })
    await expect(barra.getByRole("link")).toHaveText([/Início/, /Calendário/, /Conversas/, /Filhos/])
    await expect(barra.getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page")
    await expect(pai.getByRole("region", { name: /Precisa de você|Tudo em dia/ })).toBeVisible()

    // Nada passa da largura da tela (os filtros rolam de lado dentro da faixa deles)
    const larguraDaPagina = await pai.evaluate(() => document.documentElement.scrollWidth)
    expect(larguraDaPagina).toBeLessThanOrEqual(390)

    // Filtro por filho: só posts que se referem à Sofia
    await pai.getByRole("button", { name: "Só de Sofia" }).click()
    await expect(pai).toHaveURL(/filho=/)
    const cartoes = pai.getByRole("article")
    await expect(cartoes.first()).toBeVisible()
    for (const texto of await cartoes.allInnerTexts()) expect(texto).toContain("Sofia")

    // As opções de reação abrem acima do cartão e fecham com Esc, devolvendo o foco
    const primeiro = cartoes.first()
    const maisReacoes = primeiro.getByRole("button", { name: "Mais reações" })
    await maisReacoes.click()
    await expect(pai.getByRole("group", { name: "Reações" })).toBeVisible()
    await pai.keyboard.press("Escape")
    await expect(pai.getByRole("group", { name: "Reações" })).toBeHidden()
    await expect(maisReacoes).toBeFocused()
  })
})
