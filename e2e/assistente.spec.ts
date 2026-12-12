import { test, expect, visitar } from "./support/test"

// O app de teste sobe sem ANTHROPIC_API_KEY: o assistente aparece para a equipe, mas avisa que
// não está configurado e não deixa enviar. A conversa com a IA é testada nos testes de unidade
// e com uma API falsa, nunca com a de verdade.

test("secretaria e professora abrem o assistente, que avisa quando a IA não está configurada", async ({ abrirComo }) => {
  for (const persona of ["secretaria", "professora"] as const) {
    const page = await abrirComo(persona)
    await visitar(page, persona === "secretaria" ? "/secretary" : "/teacher")
    await page.getByRole("button", { name: "Abrir o assistente" }).click()

    const painel = page.getByRole("dialog", { name: "Assistente" })
    await expect(painel).toBeVisible()
    await expect(painel.getByText("não está configurado neste ambiente")).toBeVisible()
    await expect(painel.getByLabel("Pergunta para o assistente")).toBeDisabled()
    await expect(painel.getByRole("button", { name: "Enviar" })).toBeDisabled()

    const status = await page.request.get("/api/assistant")
    expect(status.status()).toBe(200)
    expect(await status.json()).toMatchObject({ disponivel: false })
  }
})

test("responsável não vê o assistente e a API recusa o pedido", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents")
  await expect(pai.getByRole("button", { name: "Abrir o assistente" })).toHaveCount(0)

  const pedido = await pai.request.post("/api/assistant", {
    data: { mensagens: [{ papel: "usuario", texto: "Quais alunos tem na escola?" }] },
  })
  expect(pedido.status()).toBe(403)
})

test("a API do assistente valida a conversa antes de chamar a IA", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")

  const semPergunta = await secretaria.request.post("/api/assistant", {
    data: { mensagens: [{ papel: "usuario", texto: "oi" }, { papel: "assistente", texto: "olá" }] },
  })
  expect(semPergunta.status()).toBe(400)

  const longaDemais = await secretaria.request.post("/api/assistant", {
    data: { mensagens: [{ papel: "usuario", texto: "x".repeat(1001) }] },
  })
  expect(longaDemais.status()).toBe(400)

  const formatoErrado = await secretaria.request.post("/api/assistant", { data: { pergunta: "oi" } })
  expect(formatoErrado.status()).toBe(400)
})
