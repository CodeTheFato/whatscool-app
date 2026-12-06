import { test, expect, marca, esperarEnvio, visitar } from "./support/test"

test("professora cria lição pelo calendário e o responsável vê na agenda", async ({ abrirComo }) => {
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
  await visitar(pai, "/parents/activities")
  await expect(pai.getByText(titulo)).toBeVisible()
  // Item 18 do QA: o Marcos tem dois filhos; a lição do 1º ano A é do Lucas
  await expect(pai.locator("[data-slot=card]").filter({ hasText: titulo })).toContainText("Para Lucas")
})

// Item 18 do QA: a agenda do responsável dizia "Entrega:" também em evento
test("na agenda do responsável, evento mostra a data e não a entrega", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents/activities")
  await pai.getByRole("tab", { name: "Eventos" }).click()
  const agenda = pai.locator("main main")
  await expect(agenda.getByText(/^Data:/).first()).toBeVisible()
  await expect(agenda.getByText(/Entrega:/)).toHaveCount(0)
  await expect(agenda.getByText(/^Para (Lucas|Sofia)$/).first()).toBeVisible()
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
