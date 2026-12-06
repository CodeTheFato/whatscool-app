import type { Page } from "@playwright/test"
import { test, expect } from "./support/test"

async function idDaTurma(page: Page, nome: string) {
  const resposta = await page.request.get("/api/classes")
  expect(resposta.ok()).toBeTruthy()
  const corpo = await resposta.json()
  const turmas: { id: string; name: string }[] = Array.isArray(corpo) ? corpo : corpo.classes
  const turma = turmas.find((t) => t.name === nome)
  expect(turma, `turma ${nome} no seed demo`).toBeTruthy()
  return turma!.id
}

async function titulosVisiveis(page: Page) {
  const resposta = await page.request.get("/api/announcements")
  expect(resposta.ok()).toBeTruthy()
  const comunicados: { title: string }[] = await resposta.json()
  return comunicados.map((c) => c.title)
}

test("professora não publica nem cria lição fora das turmas dela", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  const turmaDeOutraProfessora = await idDaTurma(secretaria, "2º ano B")
  const professora = await abrirComo("professora")

  const paraOutraTurma = await professora.request.post("/api/announcements", {
    data: { audienceType: "CLASS", classId: turmaDeOutraProfessora, title: "E2E sem permissão", content: "Não deveria publicar.", category: "AVISOS" },
  })
  expect(paraOutraTurma.status()).toBe(403)

  const paraEscolaInteira = await professora.request.post("/api/announcements", {
    data: { audienceType: "ALL_SCHOOL", title: "E2E sem permissão", content: "Não deveria publicar.", category: "AVISOS" },
  })
  expect(paraEscolaInteira.status()).toBe(403)

  const licaoEmOutraTurma = await professora.request.post("/api/activities", {
    data: { classId: turmaDeOutraProfessora, title: "E2E sem permissão", description: "Não deveria criar esta lição.", type: "HOMEWORK", sendToParents: false },
  })
  expect(licaoEmOutraTurma.status()).toBe(403)
})

test("responsável não publica comunicado e só recebe os da própria família", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  const turma = await idDaTurma(secretaria, "1º ano A")
  const pai = await abrirComo("pai")

  const publicar = await pai.request.post("/api/announcements", {
    data: { audienceType: "CLASS", classId: turma, title: "E2E sem permissão", content: "Não deveria publicar.", category: "AVISOS" },
  })
  expect(publicar.status()).toBe(403)

  const titulos = await titulosVisiveis(pai)
  expect(titulos).toContain("Passeio ao Zoológico — 1º ano A")
  // Cobrança individual de outra família (Gabriel, 2º ano B)
  expect(titulos).not.toContain("Mensalidade de novembro em aberto")
})

test("item 2 do QA: professora só vê comunicados das turmas dela", async ({ abrirComo }) => {
  test.fail(true, "Bug conhecido: a professora recebe todos os comunicados da escola. Tire esta linha quando o item 2 for corrigido.")
  const professora = await abrirComo("professora")
  const titulos = await titulosVisiveis(professora)
  expect(titulos).not.toContain("Mensalidade de novembro em aberto")
  expect(titulos).not.toContain("Reunião de pais — 2º ano B")
})

test("cada persona é mandada de volta para a própria área", async ({ abrirComo }) => {
  const professora = await abrirComo("professora")
  await professora.goto("/secretary/students")
  await expect(professora).toHaveURL(/\/teacher$/)

  const pai = await abrirComo("pai")
  await pai.goto("/secretary")
  await expect(pai).toHaveURL(/\/parents$/)

  const anonimo = await abrirComo("anonimo")
  await anonimo.goto("/secretary")
  await expect(anonimo).toHaveURL(/\/login/)
})
