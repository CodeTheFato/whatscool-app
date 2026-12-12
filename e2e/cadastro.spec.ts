import { test, expect, marca, esperarEnvio, visitar } from "./support/test"
import { entrar } from "./support/personas"
import { lerLogDoServidor } from "./support/servidor"

test("secretaria cadastra aluno com responsável, e o responsável ativa a conta e entra", async ({ abrirComo }) => {
  const sufixo = marca()
  const emailResponsavel = `e2e.${sufixo}@demo.whatschool.com`

  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary/students/novo")
  // E-mail e matrícula do aluno são opcionais desde a migration make_student_email_and_registration_optional
  await secretaria.locator("#studentName").fill(`Aluno E2E ${sufixo}`)
  await secretaria.locator("#dateOfBirth").fill("2019-03-10")
  await secretaria.locator("#classId").click()
  await secretaria.getByRole("option", { name: "1º ano A", exact: true }).click()
  await secretaria.locator("#parent1Name").fill(`Responsável E2E ${sufixo}`)
  await secretaria.locator("#parent1Email").fill(emailResponsavel)
  await secretaria.locator("#parent1Phone").fill("(11) 90000-0000")
  await secretaria.locator("#parent1Kinship").click()
  await secretaria.getByRole("option", { name: "Mãe", exact: true }).click()

  const [cadastro] = await Promise.all([
    esperarEnvio(secretaria, "/api/students"),
    secretaria.getByRole("button", { name: "Cadastrar aluno" }).click(),
  ])
  expect(cadastro.status(), await cadastro.text()).toBe(201)
  await expect(secretaria).toHaveURL(/\/secretary\/students$/)

  // Item 3 do QA: o cadastro não pode jogar no log o e-mail nem o token de ativação.
  const log = await lerLogDoServidor()
  if (log !== null) {
    expect(log, "e-mail do responsável no log do servidor").not.toContain(emailResponsavel)
    expect(log, "token de ativação no log do servidor").not.toMatch(/activate\?token=|Token: /)
  }

  // Ativação com o código fixo de desenvolvimento.
  // Item 1 do QA: quando a ativação por link (fase 2) entrar, este passo muda.
  const responsavel = await abrirComo("anonimo")
  await visitar(responsavel, "/activate")
  await responsavel.locator("#token").fill("123456")
  await responsavel.locator("#email").fill(emailResponsavel)
  await responsavel.locator("button[type=submit]").click()
  await responsavel.locator("#password").fill("senha-e2e-123")
  await responsavel.locator("#confirmPassword").fill("senha-e2e-123")
  await responsavel.locator("button[type=submit]").click()
  await expect(responsavel).toHaveURL(/\/login/)

  await entrar(responsavel, emailResponsavel, "senha-e2e-123")
  await expect(responsavel).toHaveURL(/\/parents$/)
})

// Item 19 do QA: salvar o cadastro vazio só mostrava um aviso, sem dizer quais campos faltavam,
// e a barra de Cancelar/Cadastrar cobria o rodapé do menu lateral
test("salvar o cadastro vazio marca cada campo que falta e leva o foco ao primeiro", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary/students/novo")
  await secretaria.getByRole("button", { name: "Cadastrar aluno" }).click()

  const nome = secretaria.locator("#studentName")
  await expect(nome).toHaveAttribute("aria-invalid", "true")
  await expect(nome).toBeFocused()
  await expect(secretaria.getByText("Informe o nome completo do aluno.")).toBeVisible()
  for (const campo of ["#parent1Name", "#parent1Email", "#parent1Phone", "#parent1Kinship"]) {
    await expect(secretaria.locator(campo)).toHaveAttribute("aria-invalid", "true")
  }

  // O erro some assim que o campo é preenchido
  await nome.fill("Aluno de teste")
  await expect(nome).not.toHaveAttribute("aria-invalid", "true")

  // O menu lateral continua clicável com a barra de salvar na tela
  await expect(secretaria.getByRole("link", { name: "Alunos" })).toBeVisible()
  const barra = await secretaria.locator("[data-sticky-footer]").boundingBox()
  const menu = await secretaria.locator("[data-slot=sidebar-container]").boundingBox()
  if (barra && menu && menu.width > 0) expect(barra.x).toBeGreaterThanOrEqual(menu.x + menu.width)
})
