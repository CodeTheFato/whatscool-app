import { test, expect, marca, esperarEnvio, visitar } from "./support/test"
import { esperarMensagem } from "./support/caixa-de-saida"
import { lerLogDoServidor, semLinhasDeAcesso } from "./support/servidor"

// Item 11 do QA: no piloto, o admin da plataforma dá acesso a uma escola criando a conta da secretaria.
// A secretaria recebe o convite por e-mail, cria a senha pelo link e entra (docs/domain/acesso.md).
test("admin convida a secretaria de uma escola, e ela cria a senha pelo link do convite e entra", async ({ abrirComo }) => {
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
  await expect(linha).toContainText("Não entrou ainda")
  await expect(linha).toContainText("Escola Modelo Ipê")

  // O convite chega por e-mail com o link de uso único
  const convite = await esperarMensagem(email, "convite")
  expect(convite.link).toMatch(/\/convite\/[\w-]{20,}$/)

  // Item 3 do QA: nem o link nem o e-mail vão para o log do servidor
  const logBruto = await lerLogDoServidor()
  if (logBruto !== null) {
    const log = semLinhasDeAcesso(logBruto)
    expect(log, "e-mail da secretaria no log do servidor").not.toContain(email)
    expect(log, "token do convite no log do servidor").not.toContain(convite.link!.split("/").at(-1)!)
  }

  const secretaria = await abrirComo("anonimo")
  await visitar(secretaria, new URL(convite.link!).pathname)
  await expect(secretaria.getByText("Escola Modelo Ipê")).toBeVisible()
  await expect(secretaria.locator("#email-convite")).toHaveValue(email)
  await secretaria.locator("#password").fill("senha-e2e-123")
  await secretaria.locator("#confirmPassword").fill("senha-e2e-123")
  await secretaria.locator("#aceite-termos").click()
  await secretaria.getByRole("button", { name: "Criar senha e entrar" }).click()
  await expect(secretaria).toHaveURL(/\/secretary$/)

  // O link não funciona duas vezes
  const outra = await abrirComo("anonimo")
  await visitar(outra, new URL(convite.link!).pathname)
  await expect(outra.getByText("Este convite não vale mais")).toBeVisible()

  // Esqueceu a senha: o link chega por e-mail e cria uma senha nova
  await visitar(outra, "/esqueci-a-senha")
  await outra.locator("#email").fill(email)
  await outra.getByRole("button", { name: "Enviar link" }).click()
  await expect(outra.getByText("Confira o seu e-mail")).toBeVisible()
  const novaSenha = await esperarMensagem(email, "nova-senha")
  await visitar(outra, new URL(novaSenha.link!).pathname)
  await outra.locator("#password").fill("outra-senha-456")
  await outra.locator("#confirmPassword").fill("outra-senha-456")
  await outra.getByRole("button", { name: "Salvar senha nova" }).click()
  await expect(outra).toHaveURL(/\/secretary$/)
})
