import type { Page } from "@playwright/test"
import { test, expect, marca } from "./support/test"

async function idDaTurma(page: Page, nome: string) {
  const resposta = await page.request.get("/api/classes")
  expect(resposta.ok()).toBeTruthy()
  const corpo = await resposta.json()
  const turmas: { id: string; name: string }[] = Array.isArray(corpo) ? corpo : corpo.classes
  const turma = turmas.find((t) => t.name === nome)
  expect(turma, `turma ${nome} no seed demo`).toBeTruthy()
  return turma!.id
}

async function comunicadosVisiveis(page: Page) {
  const resposta = await page.request.get("/api/announcements")
  expect(resposta.ok()).toBeTruthy()
  const comunicados: { id: string; title: string }[] = await resposta.json()
  return comunicados
}

const titulos = (comunicados: { title: string }[]) => comunicados.map((c) => c.title)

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

  // A prévia de quantas mensagens sairiam segue as mesmas regras de público (item 13 do QA)
  const previaDeOutraTurma = await professora.request.get(
    `/api/announcements/preview?audienceType=CLASS&classId=${turmaDeOutraProfessora}`,
  )
  expect(previaDeOutraTurma.status()).toBe(403)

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

  const doPai = titulos(await comunicadosVisiveis(pai))
  expect(doPai).toContain("Passeio ao Zoológico — 1º ano A")
  // Cobrança individual de outra família (Gabriel, 2º ano B)
  expect(doPai).not.toContain("Mensalidade de novembro em aberto")
})

// Item 2 do QA: a professora via todos os comunicados da escola, inclusive cobranças de outras famílias.
test("professora vê só os comunicados da escola inteira, das turmas dela e os que enviou", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  const todos = await comunicadosVisiveis(secretaria)
  expect(titulos(todos), "a secretaria continua vendo tudo").toContain("Mensalidade de novembro em aberto")

  const professora = await abrirComo("professora")
  const daProfessora = titulos(await comunicadosVisiveis(professora))
  expect(daProfessora).toContain("Recesso de fim de ano") // escola inteira
  expect(daProfessora).toContain("Passeio ao Zoológico — 1º ano A") // turma dela, enviado por ela
  expect(daProfessora).not.toContain("Mensalidade de novembro em aberto") // individual, de outra remetente
  expect(daProfessora).not.toContain("Reunião de pais — 2º ano B") // turma que ela não leciona

  // Nem pelo ID direto
  const cobranca = todos.find((c) => c.title === "Mensalidade de novembro em aberto")!
  const destinatarios = await professora.request.get(`/api/announcements/${cobranca.id}/recipients`)
  expect(destinatarios.status()).toBe(404)
})

// Item 25 do QA: rotas que só pediam login deixavam o responsável ver dados de outras famílias.
test("responsável não lista usuários nem abre o cadastro de aluno ou professor", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  // IDs reais do seed demo: o aluno da cobrança individual (Gabriel, outra família) e a professora de uma turma
  const comunicados: { title: string; student: { id: string } | null }[] = await (await secretaria.request.get("/api/announcements")).json()
  const alunoDeOutraFamilia = comunicados.find((c) => c.title === "Mensalidade de novembro em aberto")?.student?.id
  expect(alunoDeOutraFamilia, "cobrança individual no seed demo").toBeTruthy()
  const corpo = await (await secretaria.request.get("/api/classes")).json()
  const turmas: { teacher: { id: string } | null }[] = Array.isArray(corpo) ? corpo : corpo.classes
  const professor = turmas.find((t) => t.teacher)?.teacher?.id
  expect(professor, "turma com professora no seed demo").toBeTruthy()

  for (const persona of ["pai", "professora"] as const) {
    const pagina = await abrirComo(persona)
    expect.soft((await pagina.request.get("/api/users")).status(), `${persona}: lista de usuários`).toBe(403)
    expect.soft((await pagina.request.get(`/api/students/${alunoDeOutraFamilia}`)).status(), `${persona}: cadastro de aluno`).toBe(403)
    expect.soft((await pagina.request.get(`/api/teachers/${professor}`)).status(), `${persona}: cadastro de professor`).toBe(403)
  }
  expect((await secretaria.request.get("/api/users")).status()).toBe(200)
})

// Item 11 do QA: a secretaria criava conta de qualquer papel, inclusive ADMIN, que agora vale para todas as escolas.
test("só o admin da plataforma cria contas pela rota de usuários, e só de secretaria ou admin", async ({ abrirComo }) => {
  const conta = (role: string) => ({ data: { name: "E2E conta", email: `e2e.${marca()}@demo.whatschool.com`, role } })

  const secretaria = await abrirComo("secretaria")
  expect((await secretaria.request.post("/api/users", conta("ADMIN"))).status()).toBe(403)

  const admin = await abrirComo("admin")
  expect((await admin.request.post("/api/users", conta("TEACHER"))).status()).toBe(400)
  expect((await admin.request.post("/api/users", conta("SECRETARY"))).status(), "secretaria sem escola").toBe(400)
})

// Item 24 do QA: as rotas de escola não checavam a sessão. Qualquer pessoa listava, criava e editava escolas.
test("só o admin da plataforma lista, cria e edita escolas", async ({ abrirComo }) => {
  const anonimo = await abrirComo("anonimo")
  expect((await anonimo.request.get("/api/schools")).status()).toBe(401)
  expect((await anonimo.request.post("/api/schools", { data: { name: "E2E sem login" } })).status()).toBe(401)

  const admin = await abrirComo("admin")
  const resposta = await admin.request.get("/api/schools")
  expect(resposta.status()).toBe(200)
  const { schools } = (await resposta.json()) as { schools: { id: string }[] }
  const escola = schools[0].id

  expect((await anonimo.request.get(`/api/schools/${escola}`)).status()).toBe(401)
  expect((await anonimo.request.put(`/api/schools/${escola}`, { data: { name: "E2E sem login" } })).status()).toBe(401)

  const secretaria = await abrirComo("secretaria")
  expect((await secretaria.request.get("/api/schools")).status()).toBe(403)
  expect((await secretaria.request.put(`/api/schools/${escola}`, { data: { name: "E2E sem permissão" } })).status()).toBe(403)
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
