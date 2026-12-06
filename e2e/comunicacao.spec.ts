import { test, expect, marca, esperarEnvio, visitar } from "./support/test"
import { novaComunicacao } from "./support/comunicacao"

test("secretaria publica para a escola inteira e o responsável confirma a leitura", async ({ abrirComo }) => {
  const titulo = `E2E escola ${marca()}`

  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary/communication")
  await novaComunicacao(secretaria, {
    destino: { escola: true },
    titulo,
    mensagem: "Comunicado de teste automatizado para toda a escola.",
    exigirConfirmacao: true,
  })
  await expect(secretaria.getByText(titulo)).toBeVisible()

  const pai = await abrirComo("pai")
  await visitar(pai, "/parents/messages")
  await pai.getByText(titulo).click()
  const confirmar = pai.getByRole("button", { name: "Confirmar Leitura" })
  const [resposta] = await Promise.all([esperarEnvio(pai, /\/confirm$/, "PATCH"), confirmar.click()])
  expect(resposta.ok()).toBeTruthy()
  await expect(confirmar).toBeHidden()
})

test("professora publica só para as turmas dela, e a resposta do responsável chega até ela", async ({ abrirComo }) => {
  const titulo = `E2E turma ${marca()}`
  const duvida = `Dúvida ${marca()}`

  const professora = await abrirComo("professora")
  await visitar(professora, "/teacher/communication")
  await professora.getByRole("button", { name: "Novo Comunicado" }).click()
  const modal = professora.getByRole("dialog")
  await expect(modal.getByRole("button", { name: "Escola Inteira" })).toHaveCount(0)

  await modal.getByRole("button", { name: "Turma Inteira" }).click()
  await modal.getByRole("combobox").filter({ hasText: "Escolha uma turma" }).click()
  const turmas = await professora.getByRole("option").allInnerTexts()
  expect(turmas.map((t) => t.trim()).sort()).toEqual(["1º ano A", "Infantil 5"])
  await professora.getByRole("option", { name: "1º ano A", exact: true }).click()

  await modal.getByPlaceholder("Ex: Reunião de pais — 25/03").fill(titulo)
  await modal.getByPlaceholder("Digite sua mensagem...").fill("Lembrete da professora: trazer o livro amanhã.")
  const [publicado] = await Promise.all([
    esperarEnvio(professora, "/api/announcements"),
    modal.getByRole("button", { name: "Publicar comunicado" }).click(),
  ])
  expect(publicado.status()).toBe(201)

  // Marcos é pai do Lucas, do 1º ano A
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents/messages")
  await pai.getByText(titulo).click()
  await pai.getByPlaceholder("Digite sua resposta...").fill(duvida)
  const [resposta] = await Promise.all([
    esperarEnvio(pai, /\/reply$/),
    pai.getByRole("button", { name: "Enviar Resposta" }).click(),
  ])
  expect(resposta.status()).toBe(201)

  await visitar(professora, "/teacher/communication")
  await professora.getByRole("button", { name: "Abrir mensagens" }).click()
  await expect(professora.getByText(duvida)).toBeVisible()

  // Item 20 do QA: a lista mostrava só o nome do responsável. Agora mostra o assunto e de qual aluno é
  // (o Marcos tem dois filhos; o comunicado é do 1º ano A, então é o Lucas)
  const conversa = professora.getByRole("button", { name: new RegExp(titulo) })
  await expect(conversa).toContainText("Marcos Oliveira · Lucas Oliveira")
  await professora.getByRole("button", { name: "Fechar mensagens" }).click()
  await expect(professora.getByRole("button", { name: "Abrir mensagens" })).toBeVisible()
})

test("secretaria inicia conversa direta e o responsável do aluno recebe", async ({ abrirComo }) => {
  const mensagem = `Olá, Bruno! ${marca()}`
  const titulo = `E2E conversa ${marca()}`

  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary/communication")
  await novaComunicacao(secretaria, {
    conversa: true,
    destino: { aluno: "Laura Costa" },
    titulo,
    mensagem,
  })

  const paiDaLaura = await abrirComo("paiDaLaura")
  await visitar(paiDaLaura, "/parents/messages")
  await paiDaLaura.getByRole("button", { name: "Abrir mensagens" }).click()
  await expect(paiDaLaura.getByText(mensagem)).toBeVisible()
  await expect(paiDaLaura.getByRole("button", { name: new RegExp(titulo) })).toBeVisible()
})
