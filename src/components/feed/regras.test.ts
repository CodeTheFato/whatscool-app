// Testes das regras das telas do feed (yarn test:unit).
import { test } from "node:test"
import assert from "node:assert/strict"
import type { ItemDoFeed, PrecisaDeVoce, ReacoesDoPost, ResumoDoPost } from "@/lib/feed/tipos"
import {
  aplicarReacao,
  atualizarPendencias,
  contarNovos,
  enderecoDoFiltro,
  juntarNoFim,
  juntarNoTopo,
  lerTipoDoFiltro,
  passaNoFiltro,
  reacaoDoToque,
  reacoesPrincipais,
} from "./regras"

const reacoes = (parcial: Partial<ReacoesDoPost> = {}): ReacoesDoPost => ({
  permitidas: true,
  total: 0,
  contagem: {},
  minha: null,
  ...parcial,
})

function item(chave: string, parcial: Partial<ItemDoFeed> = {}): ItemDoFeed {
  const [origem, id] = chave.split(":") as ["comunicado" | "atividade", string]
  return {
    chave,
    origem,
    id,
    tipo: origem === "comunicado" ? "COMUNICADO" : "LICAO",
    titulo: chave,
    texto: "",
    publicadoEm: "2027-01-01T12:00:00.000Z",
    autor: { nome: "Ana", papel: "TEACHER" },
    turma: null,
    filhos: [],
    categoria: null,
    materia: null,
    data: null,
    lido: false,
    pedeCiente: false,
    cienteEm: null,
    permiteResposta: false,
    reacoes: reacoes(),
    presenca: null,
    ...parcial,
  }
}

test("reagir soma, trocar move a contagem, tirar desconta", () => {
  const inicio = reacoes({ total: 2, contagem: { CORACAO: 1, PALMAS: 1 } })
  const reagiu = aplicarReacao(inicio, "CORACAO")
  assert.deepEqual(reagiu, reacoes({ total: 3, contagem: { CORACAO: 2, PALMAS: 1 }, minha: "CORACAO" }))

  const trocou = aplicarReacao(reagiu, "RISO")
  assert.deepEqual(trocou, reacoes({ total: 3, contagem: { CORACAO: 1, PALMAS: 1, RISO: 1 }, minha: "RISO" }))

  const tirou = aplicarReacao(trocou, null)
  assert.deepEqual(tirou, reacoes({ total: 2, contagem: { CORACAO: 1, PALMAS: 1 }, minha: null }))
})

test("a reação que zera some da contagem; repetir a mesma não muda nada", () => {
  const sozinho = reacoes({ total: 1, contagem: { UAU: 1 }, minha: "UAU" })
  assert.deepEqual(aplicarReacao(sozinho, null), reacoes())
  assert.equal(aplicarReacao(sozinho, "UAU"), sozinho)
  // O original não é alterado (o estado anterior volta se o servidor recusar)
  assert.deepEqual(sozinho.contagem, { UAU: 1 })
})

test("o toque no botão dá coração ou tira a reação", () => {
  assert.equal(reacaoDoToque(null), "CORACAO")
  assert.equal(reacaoDoToque("CORACAO"), null)
  assert.equal(reacaoDoToque("PALMAS"), null)
})

test("as reações principais vêm da mais usada para a menos usada", () => {
  assert.deepEqual(reacoesPrincipais({ RISO: 1, PALMAS: 4, CORACAO: 4, OBRIGADO: 2 }), ["CORACAO", "PALMAS", "OBRIGADO"])
  assert.deepEqual(reacoesPrincipais({}), [])
})

const resumo = (chave: string, filhos: string[] = []): ResumoDoPost => {
  const [origem, id] = chave.split(":") as ["comunicado" | "atividade", string]
  return { chave, origem, id, tipo: "COMUNICADO", titulo: chave, filhos, quando: null }
}

const precisa = (parcial: Partial<PrecisaDeVoce>): PrecisaDeVoce => {
  const base = {
    cientesPendentes: [],
    presencasPendentes: [],
    licoesParaAmanha: [],
    eventosDeHoje: [],
    autorizacoesPendentes: [],
    ...parcial,
  }
  return {
    ...base,
    total:
      base.cientesPendentes.length +
      base.presencasPendentes.length +
      base.licoesParaAmanha.length +
      base.eventosDeHoje.length +
      base.autorizacoesPendentes.length,
  }
}

test("o ciente dado sai do Precisa de você", () => {
  const antes = precisa({ cientesPendentes: [resumo("comunicado:a"), resumo("comunicado:b")], licoesParaAmanha: [resumo("atividade:c")] })
  const depois = atualizarPendencias(antes, item("comunicado:a", { pedeCiente: true, cienteEm: "2027-01-01T12:00:00.000Z" }))
  assert.deepEqual(
    depois.cientesPendentes.map((p) => p.chave),
    ["comunicado:b"],
  )
  assert.equal(depois.total, 2)
  // Sem mudança: o mesmo objeto
  assert.equal(atualizarPendencias(antes, item("comunicado:z")), antes)
})

test("a presença fica só com os filhos que faltam e sai quando todos responderam", () => {
  const antes = precisa({ presencasPendentes: [resumo("atividade:e", ["Lucas Oliveira", "Sofia Oliveira"])] })
  const presenca = (lucas: "VOU" | null, sofia: "NAO_VOU" | null) => ({
    prazo: null,
    encerrada: false,
    respostas: [
      { studentId: "l", aluno: "Lucas Oliveira", resposta: lucas, pessoas: lucas ? 3 : 0 },
      { studentId: "s", aluno: "Sofia Oliveira", resposta: sofia, pessoas: 0 },
    ],
  })
  const umRespondeu = atualizarPendencias(antes, item("atividade:e", { presenca: presenca("VOU", null) }))
  assert.deepEqual(umRespondeu.presencasPendentes[0].filhos, ["Sofia Oliveira"])
  assert.equal(umRespondeu.total, 1)

  const todos = atualizarPendencias(umRespondeu, item("atividade:e", { presenca: presenca("VOU", "NAO_VOU") }))
  assert.deepEqual(todos.presencasPendentes, [])
  assert.equal(todos.total, 0)
})

test("filtro por tipo e por filho", () => {
  const licaoDoLucas = item("atividade:1", { tipo: "LICAO", filhos: [{ id: "lucas", nome: "Lucas" }] })
  const comunicadoDosDois = item("comunicado:2", {
    filhos: [
      { id: "lucas", nome: "Lucas" },
      { id: "sofia", nome: "Sofia" },
    ],
  })
  assert.ok(passaNoFiltro(licaoDoLucas, { tipo: null, filho: null }))
  assert.ok(passaNoFiltro(licaoDoLucas, { tipo: "LICAO", filho: "lucas" }))
  assert.ok(!passaNoFiltro(licaoDoLucas, { tipo: "EVENTO", filho: null }))
  assert.ok(!passaNoFiltro(licaoDoLucas, { tipo: null, filho: "sofia" }))
  assert.ok(passaNoFiltro(comunicadoDosDois, { tipo: "COMUNICADO", filho: "sofia" }))
})

test("o tipo da URL aceita só os tipos do post", () => {
  assert.equal(lerTipoDoFiltro("LICAO"), "LICAO")
  assert.equal(lerTipoDoFiltro("licao"), "LICAO")
  assert.equal(lerTipoDoFiltro(["EVENTO", "LICAO"]), "EVENTO")
  assert.equal(lerTipoDoFiltro("HOMEWORK"), null)
  assert.equal(lerTipoDoFiltro(undefined), null)
  assert.equal(enderecoDoFiltro("/parents", { tipo: null, filho: null }), "/parents")
  assert.equal(enderecoDoFiltro("/parents", { tipo: "LICAO", filho: "abc" }), "/parents?tipo=LICAO&filho=abc")
})

test("páginas: a seguinte não repete post; a primeira de novo entra no topo", () => {
  const a = item("comunicado:a")
  const b = item("comunicado:b")
  const c = item("comunicado:c")
  const d = item("comunicado:d")
  assert.deepEqual(
    juntarNoFim([a, b], [b, c]).map((i) => i.chave),
    ["comunicado:a", "comunicado:b", "comunicado:c"],
  )

  const noTopo = juntarNoTopo([b, c], [d, a, b])
  assert.equal(noTopo.recomecou, false)
  assert.deepEqual(
    noTopo.itens.map((i) => i.chave),
    ["comunicado:d", "comunicado:a", "comunicado:b", "comunicado:c"],
  )
  // Chegaram mais posts do que uma página: recomeça da primeira
  assert.deepEqual(juntarNoTopo([c], [a, b]), { itens: [a, b], recomecou: true })
})

test("novos posts: os que não estão na lista e são mais novos que o primeiro", () => {
  const velho = item("comunicado:velho", { publicadoEm: "2027-01-01T10:00:00.000Z" })
  const novo = item("comunicado:novo", { publicadoEm: "2027-01-01T11:00:00.000Z" })
  const antigoNaoCarregado = item("comunicado:antigo", { publicadoEm: "2026-12-01T10:00:00.000Z" })
  assert.equal(contarNovos([velho], [novo, velho]), 1)
  assert.equal(contarNovos([velho], [velho, antigoNaoCarregado]), 0)
})
