import { test, expect, marca, esperarEnvio, visitar } from "./support/test"
import { esperarMensagem } from "./support/caixa-de-saida"
import { lerLogDoServidor, semLinhasDeAcesso } from "./support/servidor"

// Celular único por execução: a suíte roda várias vezes no mesmo banco
function celularDoTeste() {
  const final = String(Date.now() % 100_000_000).padStart(8, "0")
  return { digitado: `(11) 9${final.slice(0, 4)}-${final.slice(4)}`, completo: `55119${final}` }
}

test("secretaria cadastra aluno só com o celular do responsável, e ele entra pelo convite do WhatsApp com código", async ({ abrirComo }) => {
  // Inclui a espera de 1 minuto entre dois códigos para o mesmo número
  test.setTimeout(180_000)
  const sufixo = marca()
  const celular = celularDoTeste()
  const nomeDoResponsavel = `Responsável E2E ${sufixo}`

  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary/students/novo")
  // E-mail do responsável é opcional: ele entra pelo celular
  await secretaria.locator("#studentName").fill(`Aluno E2E ${sufixo}`)
  await secretaria.locator("#dateOfBirth").fill("2019-03-10")
  await secretaria.locator("#classId").click()
  await secretaria.getByRole("option", { name: "1º ano A", exact: true }).click()
  await secretaria.locator("#parent1Name").fill(nomeDoResponsavel)
  await secretaria.locator("#parent1Phone").fill(celular.digitado)
  await secretaria.locator("#parent1Kinship").click()
  await secretaria.getByRole("option", { name: "Mãe", exact: true }).click()

  const [cadastro] = await Promise.all([
    esperarEnvio(secretaria, "/api/students"),
    secretaria.getByRole("button", { name: "Cadastrar aluno" }).click(),
  ])
  expect(cadastro.status(), await cadastro.text()).toBe(201)
  await expect(secretaria).toHaveURL(/\/secretary\/students$/)

  // A escola de demonstração já terminou a implantação: o convite sai na hora, pelo WhatsApp
  const convite = await esperarMensagem(celular.completo, "convite")
  expect(convite.canal).toBe("WHATSAPP")
  const token = convite.link!.split("/").at(-1)!

  // O painel de convites mostra o responsável como convidado
  await visitar(secretaria, "/secretary/convites")
  await secretaria.getByLabel("Buscar pessoa").fill(nomeDoResponsavel)
  const pessoa = secretaria.getByTestId("pessoa-convite").filter({ hasText: nomeDoResponsavel })
  await expect(pessoa).toContainText("Convidado")
  await expect(pessoa).toContainText("1º ano A")

  const responsavel = await abrirComo("anonimo")
  await visitar(responsavel, new URL(convite.link!).pathname)
  await expect(responsavel.getByText("Escola Modelo Ipê")).toBeVisible()
  await responsavel.getByRole("button", { name: "Receber código" }).click()
  const codigo = await esperarMensagem(celular.completo, "codigo")
  expect(codigo.codigo).toMatch(/^\d{6}$/)

  // Código errado não entra
  await responsavel.locator("#codigo-acesso").fill(codigo.codigo === "000000" ? "111111" : "000000")
  await responsavel.getByRole("button", { name: "Entrar" }).click()
  // O anunciador de rotas do Next também tem role="alert": filtra pelo texto
  await expect(responsavel.getByRole("alert").filter({ hasText: "Código incorreto" })).toBeVisible()

  await responsavel.locator("#codigo-acesso").fill(codigo.codigo!)
  await responsavel.getByRole("button", { name: "Entrar" }).click()

  // Aparelho novo: confirma a data de nascimento do filho. Primeiro acesso: aceita os termos.
  await expect(responsavel.getByText(/Você é responsável por/)).toContainText("Escola Modelo Ipê")
  await responsavel.locator("#nascimento-filho").fill("2018-01-01")
  await responsavel.locator("#aceite-termos").click()
  await responsavel.getByRole("button", { name: "Continuar" }).click()
  await expect(responsavel.getByRole("alert").filter({ hasText: "não confere" })).toBeVisible()
  await responsavel.locator("#nascimento-filho").fill("2019-03-10")
  await responsavel.getByRole("button", { name: "Continuar" }).click()
  await expect(responsavel).toHaveURL(/\/parents$/)

  // Item 3 do QA: nem o celular, nem o token do convite, nem o código vão para o log do servidor
  const logBruto = await lerLogDoServidor()
  if (logBruto !== null) {
    const log = semLinhasDeAcesso(logBruto)
    expect(log, "celular do responsável no log do servidor").not.toContain(celular.completo)
    expect(log, "token do convite no log do servidor").not.toContain(token)
    expect(log, "código de acesso no log do servidor").not.toMatch(new RegExp(`\\b${codigo.codigo}\\b`))
  }

  // Da segunda vez, no mesmo aparelho: só o código, sem data de nascimento nem termos
  await responsavel.context().clearCookies({ name: /session-token/ })
  await visitar(responsavel, "/login")
  await responsavel.getByRole("tab", { name: "Sou responsável" }).click()
  await responsavel.locator("#entrada-celular").fill(celular.digitado)
  // Um código por minuto para o mesmo número: o primeiro saiu há poucos segundos
  await responsavel.getByRole("button", { name: "Receber código" }).click()
  await expect(responsavel.getByRole("alert").filter({ hasText: "Espere um pouco antes de pedir outro código" })).toBeVisible()
  const espera = 61_000 - (Date.now() - Date.parse(codigo.em))
  if (espera > 0) await responsavel.waitForTimeout(espera)
  await responsavel.getByRole("button", { name: "Receber código" }).click()
  await expect(responsavel.getByText(/Enviamos um código pelo WhatsApp/)).toBeVisible()
  const segundo = await esperarMensagem(celular.completo, "codigo", codigo.em)
  await responsavel.locator("#codigo-acesso").fill(segundo.codigo!)
  await responsavel.getByRole("button", { name: "Entrar" }).click()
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
  await expect(secretaria.locator("#parent1Email")).not.toHaveAttribute("aria-invalid", "true")
  await expect(secretaria.getByText("Informe o nome completo do aluno.")).toBeVisible()
  // O e-mail do responsável é opcional; a data de nascimento do aluno é obrigatória
  for (const campo of ["#dateOfBirth", "#parent1Name", "#parent1Phone", "#parent1Kinship"]) {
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
