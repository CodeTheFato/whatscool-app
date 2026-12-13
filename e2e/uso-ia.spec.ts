import { test, expect, esperarEnvio, visitar } from "./support/test"

// Cota de IA por escola. O app de teste sobe sem ANTHROPIC_API_KEY: os pedidos bloqueados pela cota
// voltam 429 ou 403 antes de qualquer chamada à IA, o que prova que o bloqueio vem primeiro.

const pergunta = { mensagens: [{ papel: "usuario", texto: "Quantos alunos tem em cada turma?" }] }
const licao = { subject: "Matemática", grade: "1º ano", topic: "Adição com números até 10" }

test("admin zera a cota e desliga a IA de uma escola, e a equipe é bloqueada antes de chamar a IA", async ({ abrirComo }) => {
  const admin = await abrirComo("admin")
  await visitar(admin, "/admin/ia")
  await expect(admin.getByRole("heading", { name: "Uso de IA" })).toBeVisible()
  await expect(admin.getByText("Custo do mês")).toBeVisible()
  await admin.getByRole("link", { name: "Escola Modelo Ipê", exact: true }).click()
  await expect(admin).toHaveURL(/\/admin\/ia\/[^/]+$/)
  await expect(admin.getByRole("heading", { name: "Escola Modelo Ipê" })).toBeVisible()
  await expect(admin.getByText("Por pessoa")).toBeVisible()

  const escolaId = new URL(admin.url()).pathname.split("/").pop()!
  const antes = await (await admin.request.get(`/api/schools/${escolaId}/ia`)).json()
  const secretaria = await abrirComo("secretaria")
  const professora = await abrirComo("professora")

  try {
    const campo = admin.getByLabel("Cota mensal (usos)")
    await expect(campo).toHaveValue(String(antes.limite))
    await campo.fill("0")
    const [salvo] = await Promise.all([
      esperarEnvio(admin, `/api/schools/${escolaId}/ia`, "PATCH"),
      admin.getByRole("button", { name: "Salvar cota" }).click(),
    ])
    expect(salvo.status(), await salvo.text()).toBe(200)

    const semCota = await secretaria.request.post("/api/assistant", { data: pergunta })
    expect(semCota.status()).toBe(429)
    expect((await semCota.json()).error).toContain("não tem usos de IA")
    const licaoSemCota = await professora.request.post("/api/activities/ai/generate", { data: licao })
    expect(licaoSemCota.status()).toBe(429)

    // O painel do assistente recebe o motivo do bloqueio antes de a pessoa digitar
    const status = await (await secretaria.request.get("/api/assistant")).json()
    expect(status.cota.bloqueio).toContain("não tem usos de IA")

    const [desligado] = await Promise.all([
      esperarEnvio(admin, `/api/schools/${escolaId}/ia`, "PATCH"),
      admin.getByRole("switch", { name: /IA ligada/ }).click(),
    ])
    expect(desligado.status()).toBe(200)
    await expect(admin.getByRole("switch", { name: /IA ligada/ })).not.toBeChecked()
    await admin.request.patch(`/api/schools/${escolaId}/ia`, { data: { limiteMensal: antes.limite } })

    const desligada = await secretaria.request.post("/api/assistant", { data: pergunta })
    expect(desligada.status()).toBe(403)
    expect((await desligada.json()).error).toContain("desligada")
  } finally {
    const restaurado = await admin.request.patch(`/api/schools/${escolaId}/ia`, {
      data: { ativa: antes.ativa, limiteMensal: antes.limite },
    })
    expect(restaurado.status()).toBe(200)
  }
})

test("a API de configuração da IA valida a cota e só aceita o admin", async ({ abrirComo }) => {
  const admin = await abrirComo("admin")
  const { schools } = await (await admin.request.get("/api/schools?limit=50")).json()
  const escola = schools.find((item: { name: string }) => item.name === "Escola Modelo Ipê")

  expect((await admin.request.patch(`/api/schools/${escola.id}/ia`, { data: { limiteMensal: -1 } })).status()).toBe(400)
  expect((await admin.request.patch(`/api/schools/${escola.id}/ia`, { data: {} })).status()).toBe(400)

  const secretaria = await abrirComo("secretaria")
  expect((await secretaria.request.get(`/api/schools/${escola.id}/ia`)).status()).toBe(403)
  expect((await secretaria.request.patch(`/api/schools/${escola.id}/ia`, { data: { ativa: false } })).status()).toBe(403)
})

test("secretaria vê o uso de IA da escola em usos, sem custo; professora não abre a tela", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary/ia")
  await expect(secretaria.getByRole("heading", { name: "Uso de IA" })).toBeVisible()
  await expect(secretaria.getByTestId("uso-do-mes")).toContainText(/de [\d.]+ usos/)
  await expect(secretaria.getByText("Perguntas ao assistente")).toBeVisible()
  await expect(secretaria.getByText(/US\$|R\$/)).toHaveCount(0)

  const professora = await abrirComo("professora")
  await visitar(professora, "/secretary/ia")
  await expect(professora).toHaveURL(/\/teacher$/)
})
