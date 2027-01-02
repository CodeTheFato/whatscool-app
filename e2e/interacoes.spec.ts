import { readFile } from "node:fs/promises"
import type { APIRequestContext, Locator, Page } from "@playwright/test"
import { test, expect, marca, esperarEnvio, visitar } from "./support/test"

// Interações no lado da escola (docs/domain/feed.md): a escola escolhe reações e presença ao
// publicar, acompanha quem reagiu e quem confirmou, exporta a lista, lembra quem não respondeu e
// vê os números dos posts no Acompanhamento. O responsável responde pela API (a tela dele é outra).

/** AAAA-MM-DD daqui a `dias` dias, no horário de Brasília */
function diaEmBrasilia(dias: number) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(Date.now() + dias * 86_400_000))
}

async function idDaTurma(page: Page, nome: string) {
  const corpo = await (await page.request.get("/api/classes")).json()
  const turmas: { id: string; name: string }[] = Array.isArray(corpo) ? corpo : corpo.classes
  const turma = turmas.find((t) => t.name === nome)
  expect(turma, `turma ${nome} no seed demo`).toBeTruthy()
  return turma!.id
}

async function publicarPelaApi(request: APIRequestContext, dados: Record<string, unknown>) {
  const resposta = await request.post("/api/announcements", {
    data: { audienceType: "CLASS", category: "AVISOS", content: "Comunicado do teste automatizado das interações.", ...dados },
  })
  expect(resposta.status(), await resposta.text()).toBe(201)
  return (await resposta.json()).announcement.id as string
}

/** O pai (Marcos) responde pelo Lucas, do 1º ano A, como a tela dele faria */
async function responderPeloLucas(pai: Page, id: string, resposta: "VOU" | "NAO_VOU", pessoas = 0) {
  const item = await (await pai.request.get(`/api/feed/comunicado/${id}`)).json()
  const lucas = item.presenca.respostas.find((r: { aluno: string }) => r.aluno === "Lucas Oliveira")
  expect(lucas, "o Lucas recebe o post").toBeTruthy()
  const gravada = await pai.request.put(`/api/feed/comunicado/${id}/presenca`, { data: { studentId: lucas.studentId, resposta, pessoas } })
  expect(gravada.status(), await gravada.text()).toBe(200)
}

/**
 * A linha do post no Acompanhamento. A suíte roda várias vezes no mesmo banco e cada rodada publica
 * posts novos: um post mais antigo pode estar nas páginas seguintes, e o "Carregar mais" traz.
 */
async function linhaDoPost(page: Page, nome: RegExp) {
  const posts = page.getByRole("list", { name: "Posts publicados" })
  await expect(posts).toBeVisible()
  for (let pagina = 0; pagina < 15 && (await posts.getByRole("button", { name: nome }).count()) === 0; pagina++) {
    const mais = page.getByRole("button", { name: "Carregar mais" })
    if (!(await mais.isVisible())) break
    const [resposta] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/feed/escola") && r.url().includes("cursor=")),
      mais.click(),
    ])
    expect(resposta.status()).toBe(200)
    // A página nova entra na lista quando o botão volta a dizer "Carregar mais" (ou some)
    await expect(page.getByRole("button", { name: "Carregando…" })).toHaveCount(0)
  }
  return posts.getByRole("button", { name: nome })
}

/** Um cartão de número do painel ("Vão", "Não vão", "Sem resposta", "Total de pessoas") */
function cartao(painel: Locator, rotulo: string) {
  return painel.locator("dl > div").filter({ has: painel.page().getByRole("term").filter({ hasText: new RegExp(`^${rotulo}$`) }) })
}

test("secretaria pede presença ao publicar, vê quem respondeu e reagiu, exporta a lista e lembra quem falta", async ({ abrirComo }) => {
  const titulo = `E2E presença pela tela ${marca()}`
  const prazo = diaEmBrasilia(7)

  const secretaria = await abrirComo("secretaria")
  await visitar(secretaria, "/secretary/communication")
  await secretaria.getByRole("button", { name: "Novo Comunicado" }).click()
  const modal = secretaria.getByRole("dialog")
  await modal.getByRole("button", { name: "Turma Inteira" }).click()
  await modal.getByRole("combobox").filter({ hasText: "Escolha uma turma" }).click()
  await secretaria.getByRole("option", { name: "1º ano A", exact: true }).click()
  await modal.getByPlaceholder("Ex: Reunião de pais — 25/03").fill(titulo)
  await modal.getByPlaceholder("Digite sua mensagem...").fill("Festa da turma na sexta. Confirmem quantas pessoas vão!")

  // Reações vêm ligadas; presença vem desligada e, ligada, abre o prazo (opcional)
  await expect(modal.getByRole("switch", { name: "Permitir reações" })).toBeChecked()
  const presenca = modal.getByRole("switch", { name: "Pedir confirmação de presença" })
  await expect(presenca).not.toBeChecked()
  await presenca.click()
  await expect(modal.getByText("Sem prazo, as famílias podem responder a qualquer momento.")).toBeVisible()

  // Prazo no passado: a tela avisa e não deixa publicar
  await modal.getByLabel(/Prazo para responder/).fill(diaEmBrasilia(-2))
  await expect(modal.getByRole("alert")).toContainText("Esse prazo já passou")
  await expect(modal.getByRole("button", { name: /Publicar comunicado/ })).toBeDisabled()

  await modal.getByLabel(/Prazo para responder/).fill(prazo)
  await expect(modal.getByRole("alert")).toHaveCount(0)
  await expect(modal.getByText(`As famílias respondem até 23:59 de ${prazo.slice(8, 10)}/${prazo.slice(5, 7)}.`)).toBeVisible()

  const [publicado] = await Promise.all([
    esperarEnvio(secretaria, "/api/announcements"),
    modal.getByRole("button", { name: /Publicar comunicado/ }).click(),
  ])
  expect(publicado.status(), await publicado.text()).toBe(201)
  expect(publicado.request().postDataJSON()).toEqual(
    expect.objectContaining({ permiteReacoes: true, pedePresenca: true, prazoDaPresenca: prazo }),
  )
  const id: string = (await publicado.json()).announcement.id

  // O pai responde pelo Lucas e reage
  const pai = await abrirComo("pai")
  await responderPeloLucas(pai, id, "VOU", 3)
  expect((await pai.request.put(`/api/feed/comunicado/${id}/reacao`, { data: { reacao: "CORACAO" } })).status()).toBe(200)

  // A secretaria abre o comunicado e a aba de interações
  await visitar(secretaria, "/secretary/communication")
  await secretaria.getByText(titulo).first().click()
  await secretaria.getByRole("tab", { name: "Interações" }).click()
  const painel = secretaria.locator("[data-slot=painel-de-interacoes]")
  await expect(painel.getByRole("heading", { name: "Confirmação de presença" })).toBeVisible()
  await expect(painel.getByText(/^Aberta até \d{2}\/\d{2} às 23:59$/)).toBeVisible()
  await expect(cartao(painel, "Vão").getByRole("definition")).toContainText(/^1/)
  await expect(cartao(painel, "Total de pessoas").getByRole("definition")).toContainText(/^3/)
  const semResposta = Number((await cartao(painel, "Sem resposta").getByRole("definition").innerText()).match(/^\d+/)![0])
  expect(semResposta, "os outros alunos do 1º ano A ainda não responderam").toBeGreaterThan(0)

  const alunos = painel.getByRole("list", { name: "Alunos" })
  const lucas = alunos.getByRole("listitem").filter({ hasText: "Lucas Oliveira" })
  await expect(lucas).toContainText("Vai · 3 pessoas")
  await expect(lucas).toContainText("Marcos Oliveira respondeu")
  // Filtro "Vão": só o Lucas; busca sem acento
  await painel.getByRole("button", { name: /^Vão/ }).click()
  await expect(alunos.getByRole("listitem")).toHaveCount(1)
  await painel.getByRole("button", { name: /^Todos/ }).click()
  await painel.getByRole("searchbox", { name: "Buscar na lista de presença" }).fill("lucas oliveira")
  await expect(alunos.getByRole("listitem")).toHaveCount(1)

  await expect(painel.getByRole("list", { name: "Quem reagiu" }).getByRole("listitem")).toContainText("Marcos Oliveira")
  await expect(painel.getByRole("button", { name: "Coração: 1" })).toBeVisible()

  // Exportar lista: baixa o CSV da API
  const [download] = await Promise.all([
    secretaria.waitForEvent("download"),
    painel.getByRole("link", { name: "Exportar lista" }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/\.csv$/)
  const csv = await readFile((await download.path())!, "utf8")
  expect(csv).toContain("Turma;Aluno;Resposta;Pessoas;Respondido por;Respondido em\r\n")
  expect(csv).toContain("1º ano A;Lucas Oliveira;Vai;3;Marcos Oliveira;")

  // Lembrete: confirma antes; nos testes a fila do WhatsApp está vazia, e a tela explica que nada saiu
  await painel.getByRole("button", { name: "Lembrar quem não respondeu" }).click()
  const confirmacao = secretaria.getByRole("dialog", { name: "Lembrar quem não respondeu?" })
  await expect(confirmacao).toContainText(`${semResposta} ${semResposta === 1 ? "aluno ainda está" : "alunos ainda estão"} sem resposta`)
  const [lembrete] = await Promise.all([
    esperarEnvio(secretaria, `/api/feed/comunicado/${id}/lembrete-presenca`),
    confirmacao.getByRole("button", { name: "Enviar lembrete" }).click(),
  ])
  expect(lembrete.status()).toBe(200)
  expect(await lembrete.json()).toEqual({ enviados: 0, motivo: "ENVIO_INATIVO" })
  await expect(confirmacao).toBeHidden()
  await expect(painel.getByRole("status").filter({ hasText: "Nenhuma mensagem saiu" })).toContainText(
    "o envio pelo WhatsApp não está ativo neste ambiente",
  )
  // Nada saiu: o post continua liberado para outro lembrete
  await expect(painel.getByRole("button", { name: "Lembrar quem não respondeu" })).toBeEnabled()
})

test("professora cria evento com confirmação de presença e acompanha no detalhe", async ({ abrirComo }) => {
  const titulo = `E2E evento com presença ${marca()}`
  const dia = diaEmBrasilia(10)

  const professora = await abrirComo("professora")
  await visitar(professora, "/teacher/activities")
  await professora.getByRole("button", { name: "Nova Atividade" }).click()
  const formulario = professora.getByRole("dialog")

  // Lição: só reações
  await expect(formulario.getByRole("switch", { name: "Permitir reações" })).toBeChecked()
  await expect(formulario.getByRole("switch", { name: "Pedir confirmação de presença" })).toHaveCount(0)

  await formulario.getByRole("button", { name: "Evento", exact: true }).click()
  await formulario.getByRole("combobox").first().click()
  await professora.getByRole("option", { name: /^1º ano A/ }).click()
  await formulario.getByPlaceholder("Ex: Exercícios de frações - Capítulo 5").fill(titulo)
  await formulario.getByPlaceholder("Descreva a atividade com instruções claras...").fill("Apresentação de música da turma no pátio.")
  await formulario.getByLabel("Data do evento").fill(dia)
  await formulario.getByRole("switch", { name: "Pedir confirmação de presença" }).click()
  await expect(formulario.getByText(`Sem prazo, vale até o fim do dia do evento (${dia.slice(8, 10)}/${dia.slice(5, 7)} às 23:59).`)).toBeVisible()

  // Prazo depois do evento: recusado na tela
  await formulario.getByLabel(/Prazo para responder/).fill(diaEmBrasilia(12))
  await expect(formulario.getByRole("alert")).toHaveText("O prazo precisa terminar até o dia do evento")
  await formulario.getByRole("button", { name: "Tirar o prazo" }).click()
  await expect(formulario.getByRole("alert")).toHaveCount(0)

  const [resposta] = await Promise.all([
    esperarEnvio(professora, "/api/activities"),
    formulario.getByRole("button", { name: "Criar Atividade" }).click(),
  ])
  expect(resposta.status(), await resposta.text()).toBe(201)
  expect(resposta.request().postDataJSON()).toEqual(
    expect.objectContaining({ type: "EVENT", permiteReacoes: true, pedePresenca: true, prazoDaPresenca: null }),
  )

  await professora.getByText(titulo).first().click()
  const detalhe = professora.getByRole("dialog", { name: titulo })
  const painel = detalhe.locator("[data-slot=painel-de-interacoes]")
  await expect(painel.getByRole("heading", { name: "Confirmação de presença" })).toBeVisible()
  // Sem prazo próprio, vale até o fim do dia do evento
  await expect(painel.getByText(`Aberta até ${dia.slice(8, 10)}/${dia.slice(5, 7)} às 23:59`)).toBeVisible()
  await expect(cartao(painel, "Vão").getByRole("definition")).toContainText(/^0/)
  await expect(painel.getByRole("heading", { name: "Reações" })).toBeVisible()
  await expect(painel.getByText("Nenhuma reação ainda.", { exact: false })).toBeVisible()
})

test("o acompanhamento lista os posts com os números e abre as interações", async ({ abrirComo }) => {
  const titulo = `E2E acompanhamento ${marca()}`
  const secretaria = await abrirComo("secretaria")
  const turma = await idDaTurma(secretaria, "1º ano A")
  const id = await publicarPelaApi(secretaria.request, { classId: turma, title: titulo, pedePresenca: true })
  const pai = await abrirComo("pai")
  await responderPeloLucas(pai, id, "NAO_VOU")

  await visitar(secretaria, "/secretary/acompanhamento")
  await expect(secretaria.getByRole("heading", { level: 1 })).toHaveText("Acompanhamento")
  const posts = secretaria.getByRole("list", { name: "Posts publicados" })
  const linha = posts.getByRole("button", { name: new RegExp(titulo) })
  await expect(linha).toBeVisible()
  await expect(linha).toContainText("Comunicado")
  await expect(linha).toContainText("1º ano A")
  await expect(linha).toContainText(/0 de \d+ leram/)
  await expect(linha).toContainText("0 vão · 1 não vai")
  await expect(linha).toContainText("sem resposta")
  await linha.click()
  const painelLateral = secretaria.getByRole("dialog", { name: titulo })
  await expect(painelLateral).toBeVisible()
  const painel = painelLateral.locator("[data-slot=painel-de-interacoes]")
  await expect(cartao(painel, "Não vão").getByRole("definition")).toContainText(/^1/)
  await expect(painel.getByRole("list", { name: "Alunos" }).getByRole("listitem").filter({ hasText: "Lucas Oliveira" })).toContainText(
    "Não vai",
  )

  // Filtro por turma: o post do 1º ano A some no 2º ano B
  await secretaria.keyboard.press("Escape")
  await expect(painelLateral).toBeHidden()
  await secretaria.getByRole("combobox", { name: "Turma" }).click()
  const [doSegundoAno] = await Promise.all([
    secretaria.waitForResponse((r) => r.url().includes("/api/feed/escola") && r.url().includes("turma=")),
    secretaria.getByRole("option", { name: "2º ano B", exact: true }).click(),
  ])
  expect(doSegundoAno.status()).toBe(200)
  await expect(posts.getByRole("button", { name: new RegExp(titulo) })).toHaveCount(0)
  // O evento da secretaria para duas turmas aparece uma vez, como "Várias turmas", com a presença do seed
  const piquenique = await linhaDoPost(secretaria, /Piquenique de volta às aulas/)
  await expect(piquenique).toHaveCount(1)
  await expect(piquenique).toContainText("Várias turmas")
  await expect(piquenique).toContainText(/\d+ (vai|vão) · \d+ (não vai|não vão)/)
})

test("no acompanhamento, a professora só filtra pelas turmas em que dá aula", async ({ abrirComo }) => {
  const titulo = `E2E 2º ano B fora da professora ${marca()}`
  const secretaria = await abrirComo("secretaria")
  const deOutra = await idDaTurma(secretaria, "2º ano B")
  await publicarPelaApi(secretaria.request, { classId: deOutra, title: titulo })

  const professora = await abrirComo("professora")
  await visitar(professora, "/teacher/acompanhamento")
  const posts = professora.getByRole("list", { name: "Posts publicados" })
  await expect(posts).toBeVisible()
  await expect(posts.getByRole("button", { name: new RegExp(titulo) })).toHaveCount(0)

  await professora.getByRole("combobox", { name: "Turma" }).click()
  const opcoes = (await professora.getByRole("option").allInnerTexts()).map((t) => t.trim())
  expect(opcoes[0]).toBe("Todas as minhas turmas")
  expect(opcoes.slice(1).sort()).toEqual(["1º ano A", "Infantil 5"])
  await professora.keyboard.press("Escape")
})
