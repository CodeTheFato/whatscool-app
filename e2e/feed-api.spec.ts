import type { APIRequestContext, Page } from "@playwright/test"
import { test, expect, marca } from "./support/test"
import { lerLogDoServidor } from "./support/servidor"

// API do feed da escola (docs/domain/feed.md): o responsável lista, pagina, reage e confirma
// presença; a escola acompanha, exporta e lembra. As telas vêm depois, em cima destas rotas.

interface Item {
  chave: string
  origem: "comunicado" | "atividade"
  id: string
  titulo: string
  filhos: { id: string; nome: string }[]
  reacoes: { permitidas: boolean; total: number; contagem: Record<string, number>; minha: string | null }
  presenca: {
    prazo: string | null
    encerrada: boolean
    respostas: { studentId: string; aluno: string; resposta: string | null; pessoas: number }[]
  } | null
}

async function idDaTurma(page: Page, nome: string) {
  const corpo = await (await page.request.get("/api/classes")).json()
  const turmas: { id: string; name: string }[] = Array.isArray(corpo) ? corpo : corpo.classes
  const turma = turmas.find((t) => t.name === nome)
  expect(turma, `turma ${nome} no seed demo`).toBeTruthy()
  return turma!.id
}

// A secretaria publica um comunicado pela API, como a tela faz
async function publicar(request: APIRequestContext, dados: Record<string, unknown>) {
  const resposta = await request.post("/api/announcements", {
    data: { audienceType: "CLASS", category: "AVISOS", content: "Comunicado do teste automatizado do feed.", ...dados },
  })
  expect(resposta.status(), await resposta.text()).toBe(201)
  return (await resposta.json()).announcement.id as string
}

const emUmaSemana = () => new Date(Date.now() + 7 * 24 * 3_600_000).toISOString()

test("responsável lista o feed e pagina pelo cursor sem repetir nem pular posts", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")

  const todos: { itens: Item[]; proximoCursor: string | null } = await (await pai.request.get("/api/feed?limite=50")).json()
  expect(todos.itens.length, "o seed demo tem vários posts para o Marcos").toBeGreaterThan(3)
  const chaves = todos.itens.map((i) => i.chave)
  expect(new Set(chaves).size, "nenhum post repetido (evento para várias turmas aparece uma vez)").toBe(chaves.length)

  const primeira = await (await pai.request.get("/api/feed?limite=2")).json()
  expect(primeira.itens).toHaveLength(2)
  expect(primeira.proximoCursor).toBeTruthy()

  const paginadas: string[] = []
  let cursor: string | null = null
  do {
    const url: string = `/api/feed?limite=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`
    const pagina: { itens: Item[]; proximoCursor: string | null } = await (await pai.request.get(url)).json()
    paginadas.push(...pagina.itens.map((i) => i.chave))
    cursor = pagina.proximoCursor
  } while (cursor && paginadas.length < 60)
  expect(paginadas.slice(0, chaves.length)).toEqual(chaves)

  expect((await pai.request.get("/api/feed?cursor=inventado")).status()).toBe(400)

  // Filtro por filho: só o que se refere à Sofia (2º ano B)
  const sofia = todos.itens.flatMap((i) => i.filhos).find((f) => f.nome.startsWith("Sofia"))
  expect(sofia, "Sofia aparece em algum post").toBeTruthy()
  const daSofia: { itens: Item[] } = await (await pai.request.get(`/api/feed?limite=50&filho=${sofia!.id}`)).json()
  expect(daSofia.itens.length).toBeGreaterThan(0)
  for (const item of daSofia.itens) expect(item.filhos.map((f) => f.id)).toContain(sofia!.id)

  // Filho de outra família
  const paiDaLaura = await abrirComo("paiDaLaura")
  expect((await paiDaLaura.request.get(`/api/feed?filho=${sofia!.id}`)).status()).toBe(403)
})

test("responsável reage, troca e tira a reação; os outros veem só a contagem", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  const turma = await idDaTurma(secretaria, "1º ano A")
  const id = await publicar(secretaria.request, { classId: turma, title: `E2E reação ${marca()}` })
  const url = `/api/feed/comunicado/${id}/reacao`

  const pai = await abrirComo("pai")
  let reacoes = await (await pai.request.put(url, { data: { reacao: "CORACAO" } })).json()
  expect(reacoes).toEqual({ permitidas: true, total: 1, contagem: { CORACAO: 1 }, minha: "CORACAO" })

  reacoes = await (await pai.request.put(url, { data: { reacao: "PALMAS" } })).json()
  expect(reacoes).toEqual({ permitidas: true, total: 1, contagem: { PALMAS: 1 }, minha: "PALMAS" })

  expect((await pai.request.put(url, { data: { reacao: "❤️" } })).status()).toBe(400)

  // O outro responsável da turma vê a contagem, não quem reagiu
  const paiDaLaura = await abrirComo("paiDaLaura")
  const visto: Item = await (await paiDaLaura.request.get(`/api/feed/comunicado/${id}`)).json()
  expect(visto.reacoes).toEqual({ permitidas: true, total: 1, contagem: { PALMAS: 1 }, minha: null })
  expect(JSON.stringify(visto)).not.toContain("Marcos")

  // A escola vê quem reagiu
  const interacoes = await (await secretaria.request.get(`/api/feed/comunicado/${id}/interacoes`)).json()
  expect(interacoes.reacoes.pessoas).toEqual([expect.objectContaining({ nome: "Marcos Oliveira", reacao: "PALMAS" })])
  expect(interacoes.presenca).toBeNull()

  reacoes = await (await pai.request.delete(url)).json()
  expect(reacoes).toEqual({ permitidas: true, total: 0, contagem: {}, minha: null })

  // Post que não aceita reações
  const semReacoes = await publicar(secretaria.request, { classId: turma, title: `E2E sem reação ${marca()}`, permiteReacoes: false })
  const recusada = await pai.request.put(`/api/feed/comunicado/${semReacoes}/reacao`, { data: { reacao: "RISO" } })
  expect(recusada.status()).toBe(400)
  expect((await recusada.json()).error).toBe("Este post não aceita reações")
})

test("secretaria pede presença, o responsável responde pelo filho e a escola acompanha e exporta", async ({ abrirComo }) => {
  const titulo = `E2E presença ${marca()}`
  const secretaria = await abrirComo("secretaria")
  const turma = await idDaTurma(secretaria, "1º ano A")
  const id = await publicar(secretaria.request, { classId: turma, title: titulo, pedePresenca: true, prazoDaPresenca: emUmaSemana() })

  const pai = await abrirComo("pai")
  const item: Item = await (await pai.request.get(`/api/feed/comunicado/${id}`)).json()
  expect(item.presenca?.encerrada).toBe(false)
  // Marcos tem o Lucas no 1º ano A e a Sofia no 2º ano B: só o Lucas recebe
  expect(item.presenca?.respostas).toEqual([expect.objectContaining({ aluno: "Lucas Oliveira", resposta: null, pessoas: 0 })])
  const lucas = item.presenca!.respostas[0].studentId

  const url = `/api/feed/comunicado/${id}/presenca`
  const resposta = await pai.request.put(url, { data: { studentId: lucas, resposta: "VOU", pessoas: 3 } })
  expect(resposta.status(), await resposta.text()).toBe(200)
  expect((await resposta.json()).respostas).toEqual([{ studentId: lucas, aluno: "Lucas Oliveira", resposta: "VOU", pessoas: 3 }])

  const semPessoas = await pai.request.put(url, { data: { studentId: lucas, resposta: "VOU", pessoas: 0 } })
  expect(semPessoas.status()).toBe(400)
  expect((await semPessoas.json()).error).toMatch(/de 1 a 10/)

  // Outra família não responde pelo Lucas
  const paiDaLaura = await abrirComo("paiDaLaura")
  const deOutro = await paiDaLaura.request.put(url, { data: { studentId: lucas, resposta: "NAO_VOU" } })
  expect(deOutro.status()).toBe(403)

  // Filho do Marcos que não é destinatário (Sofia, 2º ano B)
  const feed: { itens: Item[] } = await (await pai.request.get("/api/feed?limite=50")).json()
  const sofia = feed.itens.flatMap((i) => i.filhos).find((f) => f.nome.startsWith("Sofia"))!
  expect((await pai.request.put(url, { data: { studentId: sofia.id, resposta: "VOU", pessoas: 1 } })).status()).toBe(403)

  // A escola: resumo por turma, por aluno e quem respondeu
  const interacoes = await (await secretaria.request.get(`/api/feed/comunicado/${id}/interacoes`)).json()
  expect(interacoes.presenca.totais.vao).toBe(1)
  expect(interacoes.presenca).toEqual(expect.objectContaining({ ultimoLembreteEm: null, proximoLembreteEm: null }))
  expect(interacoes.presenca.totais.pessoas).toBe(3)
  expect(interacoes.presenca.totais.semResposta).toBeGreaterThan(0)
  expect(interacoes.presenca.porTurma).toEqual([expect.objectContaining({ turma: "1º ano A", vao: 1, pessoas: 3 })])
  expect(interacoes.presenca.alunos).toContainEqual(
    expect.objectContaining({ aluno: "Lucas Oliveira", resposta: "VOU", pessoas: 3, respondidoPor: "Marcos Oliveira" }),
  )

  const csv = await secretaria.request.get(`/api/feed/comunicado/${id}/presenca.csv`)
  expect(csv.status()).toBe(200)
  expect(csv.headers()["content-type"]).toContain("text/csv")
  expect(csv.headers()["content-disposition"]).toContain("attachment")
  const texto = (await csv.body()).toString("utf8")
  expect(texto.startsWith("﻿"), "BOM para o Excel ler os acentos").toBe(true)
  expect(texto).toContain("Turma;Aluno;Resposta;Pessoas;Respondido por;Respondido em\r\n")
  expect(texto).toContain("1º ano A;Lucas Oliveira;Vai;3;Marcos Oliveira;")
  expect(texto).toContain("Sem resposta")

  // Feed da turma com o resumo do post
  const daTurma = await (await secretaria.request.get(`/api/feed/escola?turma=${turma}&limite=50`)).json()
  const noFeed = daTurma.itens.find((i: Item) => i.id === id)
  expect(noFeed.resumo.presenca).toEqual(expect.objectContaining({ vao: 1, pessoas: 3 }))
  expect(noFeed.resumo.destinatarios).toBeGreaterThan(0)

  // Lembrete: nos testes a fila do WhatsApp está vazia, então nada sai e nada quebra
  const lembrete = await secretaria.request.post(`/api/feed/comunicado/${id}/lembrete-presenca`)
  expect(lembrete.status()).toBe(200)
  expect(await lembrete.json()).toEqual({ enviados: 0, motivo: "ENVIO_INATIVO" })
  const log = await lerLogDoServidor()
  if (log !== null) expect(log).toContain(`Lembrete de presença não enviado. comunicado:${id}`)
  // Um lembrete por post a cada 24 horas, contado só quando alguma mensagem entrou na fila. Aqui
  // nada entrou: o post continua sem lembrete e um segundo clique não é recusado. O 409 do segundo
  // lembrete em menos de 24 horas está nos testes de unidade (src/lib/feed/regras.test.ts), porque
  // sem a fila do WhatsApp nenhum lembrete sai.
  const depois = await (await secretaria.request.get(`/api/feed/comunicado/${id}/interacoes`)).json()
  expect(depois.presenca).toEqual(expect.objectContaining({ ultimoLembreteEm: null, proximoLembreteEm: null }))
  const denovo = await secretaria.request.post(`/api/feed/comunicado/${id}/lembrete-presenca`)
  expect(denovo.status(), await denovo.text()).toBe(200)

  // Responsável não vê o lado da escola
  expect((await pai.request.get(`/api/feed/comunicado/${id}/interacoes`)).status()).toBe(403)
  expect((await pai.request.get(`/api/feed/comunicado/${id}/presenca.csv`)).status()).toBe(403)
})

test("professora não acompanha turma em que não dá aula", async ({ abrirComo }) => {
  const secretaria = await abrirComo("secretaria")
  const deOutraProfessora = await idDaTurma(secretaria, "2º ano B")
  const daProfessora = await idDaTurma(secretaria, "1º ano A")
  const id = await publicar(secretaria.request, { classId: deOutraProfessora, title: `E2E 2º ano B ${marca()}`, pedePresenca: true })

  const professora = await abrirComo("professora")
  const feedDeOutra = await professora.request.get(`/api/feed/escola?turma=${deOutraProfessora}`)
  expect(feedDeOutra.status()).toBe(403)
  expect((await feedDeOutra.json()).error).toBe("Você não dá aula nesta turma")
  expect((await professora.request.get(`/api/feed/comunicado/${id}/interacoes`)).status()).toBe(403)
  expect((await professora.request.get(`/api/feed/comunicado/${id}/presenca.csv`)).status()).toBe(403)
  expect((await professora.request.post(`/api/feed/comunicado/${id}/lembrete-presenca`)).status()).toBe(403)

  expect((await professora.request.get(`/api/feed/escola?turma=${daProfessora}`)).status()).toBe(200)
})

test("precisa de você lista o ciente pendente até o responsável confirmar", async ({ abrirComo }) => {
  const titulo = `E2E ciente ${marca()}`
  const secretaria = await abrirComo("secretaria")
  const turma = await idDaTurma(secretaria, "1º ano A")
  const id = await publicar(secretaria.request, { classId: turma, title: titulo, requiresConfirmation: true })

  const pai = await abrirComo("pai")
  const antes = await (await pai.request.get("/api/feed/precisa-de-voce")).json()
  expect(antes.cientesPendentes).toContainEqual(
    expect.objectContaining({ chave: `comunicado:${id}`, titulo, filhos: ["Lucas Oliveira"] }),
  )
  const soma =
    antes.cientesPendentes.length +
    antes.presencasPendentes.length +
    antes.licoesParaAmanha.length +
    antes.eventosDeHoje.length +
    antes.autorizacoesPendentes.length
  expect(antes.total).toBe(soma)

  const ciente = await pai.request.post(`/api/feed/comunicado/${id}/ciente`)
  expect(ciente.status()).toBe(200)
  expect((await ciente.json()).cienteEm).toBeTruthy()

  const depois = await (await pai.request.get("/api/feed/precisa-de-voce")).json()
  expect(depois.cientesPendentes.map((c: { id: string }) => c.id)).not.toContain(id)
  expect(depois.total).toBe(antes.total - 1)

  const item: Item & { cienteEm: string | null } = await (await pai.request.get(`/api/feed/comunicado/${id}`)).json()
  expect(item.cienteEm).toBeTruthy()
})
