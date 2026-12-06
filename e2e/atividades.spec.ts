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
