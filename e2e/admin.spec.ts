import { test, expect, marca, esperarEnvio, visitar } from "./support/test"
import { entrar } from "./support/personas"

// Item 11 do QA: no piloto, o admin da plataforma dá acesso a uma escola criando a conta da secretaria.
test("admin cria o acesso da secretaria de uma escola, e a secretaria ativa a conta e entra", async ({ abrirComo }) => {
  const sufixo = marca()
  const email = `secretaria.e2e.${sufixo}@demo.whatschool.com`

  const admin = await abrirComo("admin")
  await visitar(admin, "/admin/users")
  await expect(admin.getByRole("columnheader", { name: "Escola" })).toBeVisible()
  // Item 21 do QA: aluno não tem login e aparecia como "Inativo"
  await expect(admin.getByText("Sem acesso", { exact: true }).first()).toBeVisible()
  await expect(admin.getByText("Inativo", { exact: true })).toHaveCount(0)

  await admin.getByRole("button", { name: "Adicionar acesso" }).click()
  const dialogo = admin.getByRole("dialog")
  await dialogo.locator("#name").fill(`Secretaria E2E ${sufixo}`)
  await dialogo.locator("#email").fill(email)
  await dialogo.getByRole("combobox", { name: "Escola" }).click()
  await admin.getByRole("option", { name: "Escola Modelo Ipê" }).click()
  const [criacao] = await Promise.all([
    esperarEnvio(admin, "/api/users"),
    dialogo.getByRole("button", { name: "Criar acesso" }).click(),
  ])
  expect(criacao.status(), await criacao.text()).toBe(201)

  const linha = admin.getByRole("row", { name: new RegExp(`Secretaria E2E ${sufixo}`) })
  await expect(linha).toContainText("Aguardando ativação")
  await expect(linha).toContainText("Escola Modelo Ipê")

  // Ativação com o código fixo de desenvolvimento (item 1 do QA, fase 2)
  const secretaria = await abrirComo("anonimo")
  await visitar(secretaria, "/activate")
  await secretaria.locator("#token").fill("123456")
  await secretaria.locator("#email").fill(email)
  await secretaria.locator("button[type=submit]").click()
  await secretaria.locator("#password").fill("senha-e2e-123")
  await secretaria.locator("#confirmPassword").fill("senha-e2e-123")
  await secretaria.locator("button[type=submit]").click()
  await expect(secretaria).toHaveURL(/\/login/)

  await entrar(secretaria, email, "senha-e2e-123")
  await expect(secretaria).toHaveURL(/\/secretary$/)
})
