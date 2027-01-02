import { test, expect, marca, esperarEnvio, visitar } from "./support/test"

test("professora cria lição pelo calendário e o responsável vê no feed", async ({ abrirComo }) => {
  const titulo = `E2E lição ${marca()}`

  const professora = await abrirComo("professora")
  await visitar(professora, "/teacher/calendar")
  await professora.getByRole("button", { name: /Nova Atividade|Novo Evento/ }).first().click()
  const formulario = professora.getByRole("dialog")
  await formulario.getByPlaceholder("Ex: Exercícios de frações - Capítulo 5").fill(titulo)
  await formulario.getByPlaceholder("Descreva a atividade com instruções claras...").fill("Ler as páginas 10 a 12 do livro.")
  await formulario.getByRole("combobox").first().click()
  // Aqui a opção vem com a série: "1º ano A - 1º ano do Fundamental"
  await professora.getByRole("option", { name: /^1º ano A/ }).click()
  const [resposta] = await Promise.all([
    esperarEnvio(professora, "/api/activities"),
    formulario.getByRole("button", { name: /Criar Atividade|Criar Evento/ }).click(),
  ])
  expect(resposta.status(), await resposta.text()).toBe(201)

  const pai = await abrirComo("pai")
  await visitar(pai, "/parents?tipo=LICAO")
  const cartao = pai.getByRole("article", { name: titulo })
  await expect(cartao).toBeVisible()
  await expect(cartao).toContainText("Ler as páginas 10 a 12 do livro.")
  // Item 18 do QA: o Marcos tem dois filhos; a lição do 1º ano A é do Lucas
  await expect(cartao).toContainText("1º ano A")
  await expect(cartao).toContainText("Lucas")
  await expect(cartao).not.toContainText("Sofia")
})

// Item 18 do QA: a agenda do responsável dizia "Entrega:" também em evento. No feed, o evento mostra o dia dele.
test("no feed do responsável, evento mostra a data e não a entrega", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents?tipo=EVENTO")
  const eventos = pai.getByRole("article")
  await expect(eventos.first()).toBeVisible()
  for (const texto of await eventos.allInnerTexts()) {
    expect(texto).toContain("Evento")
    expect(texto).not.toMatch(/Entrega/)
    expect(texto).toMatch(/Lucas|Sofia/)
  }
  await expect(eventos.first().locator("time").nth(1)).toHaveText(/hoje|amanhã|ontem|\d{2}\/\d{2}/)
})

// Item 7 do QA: um item do tipo NOTE derrubava a agenda e o detalhe da atividade.
// O seed demo cria "Dia do brinquedo" como NOTE para manter este teste.
test("recado (tipo NOTE) aparece na agenda e no detalhe sem quebrar a tela", async ({ abrirComo }) => {
  const professora = await abrirComo("professora")
  await visitar(professora, "/teacher/activities")

  const recado = professora.getByText("Dia do brinquedo").first()
  await expect(recado).toBeVisible()
  await expect(professora.getByText("Recado").first()).toBeVisible()

  await recado.click()
  await expect(professora.getByRole("dialog").getByText("Recado")).toBeVisible()
})

// Item 15 do QA: o gerador de lição usava um modelo aposentado e falhava sem explicar. Sem a chave
// da IA (como no CI), o painel avisa antes de a professora digitar o tema, e a API diz o motivo.
test("sem a chave da IA, o painel de gerar lição avisa e não deixa gerar", async ({ abrirComo }) => {
  const professora = await abrirComo("professora")
  const { disponivel } = await (await professora.request.get("/api/activities/ai/generate")).json()
  test.skip(disponivel, "Este ambiente tem a chave da IA, e o teste não gera lição de verdade")

  await visitar(professora, "/teacher/calendar")
  await professora.getByRole("button", { name: /Nova Atividade|Novo Evento/ }).first().click()
  const formulario = professora.getByRole("dialog")
  await formulario.getByRole("button", { name: /Gerar com IA/ }).click()
  await expect(formulario.getByRole("status")).toContainText("não está configurada")
  await formulario.getByPlaceholder("Ex: Frações com denominadores diferentes, soma e subtração").fill("Frações com denominadores diferentes")
  await expect(formulario.getByRole("button", { name: "Gerar Lição de Casa" })).toBeDisabled()

  const resposta = await professora.request.post("/api/activities/ai/generate", {
    data: { subject: "Matemática", grade: "1º ano", topic: "Frações simples" },
  })
  expect(resposta.status()).toBe(503)
  expect((await resposta.json()).error).toContain("não está configurada")
})
