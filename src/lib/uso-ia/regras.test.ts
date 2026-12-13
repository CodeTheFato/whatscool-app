import { test } from "node:test"
import assert from "node:assert/strict"
import {
  avisoDeCota,
  conferirCota,
  cotacaoDoDolar,
  custoDaChamada,
  diaDeHoje,
  dolar,
  mesDaCota,
  PADROES,
  porcentagemUsada,
  somarChamadas,
  ultimosMeses,
  type SituacaoDaCota,
} from "./regras"

const SP = "America/Sao_Paulo"
const perto = (valor: number, esperado: number) => assert.ok(Math.abs(valor - esperado) < 1e-9, `${valor} ≠ ${esperado}`)

test("custo segue a tabela oficial por milhão de tokens", () => {
  // Até 100 mil tokens de prompt: US$ 0,10 por milhão
  perto(custoDaChamada("claude-haiku-5-5", { input_tokens: 100_000, output_tokens: 0 }), 0.01)
  perto(custoDaChamada("claude-haiku-5-5", { input_tokens: 0, output_tokens: 1_000_000 }), 0.5)
  perto(custoDaChamada("claude-opus-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 }), 24)
  perto(
    custoDaChamada("claude-sonnet-5-5", {
      input_tokens: 0,
      output_tokens: 0,
      cache_read_input_tokens: 1_000_000,
      cache_creation_input_tokens: 1_000_000,
    }),
    0.1 + 2.5,
  )
})

test("pergunta típica medida no teste real custa cerca de um décimo de centavo", () => {
  // Pergunta de 2 chamadas do teste de 12/12: 7.537 tokens de entrada e 1.120 de saída
  perto(custoDaChamada("claude-haiku-5-5", { input_tokens: 7537, output_tokens: 1120 }), 0.0013137)
})

test("no Haiku, prompt acima de 100 mil tokens paga a tabela de contexto longo", () => {
  perto(custoDaChamada("claude-haiku-5-5", { input_tokens: 100_001, output_tokens: 0 }), (100_001 * 0.5) / 1e6)
  // O cache conta no tamanho do prompt
  perto(custoDaChamada("claude-haiku-5-5", { input_tokens: 60_000, output_tokens: 1000, cache_read_input_tokens: 50_000 }), (60_000 * 0.5 + 1000 * 2.5 + 50_000 * 0.05) / 1e6)
})

test("modelo fora da tabela é cobrado como o mais caro", () => {
  assert.equal(
    custoDaChamada("modelo-novo", { input_tokens: 1000, output_tokens: 1000 }),
    custoDaChamada("claude-opus-5-5", { input_tokens: 1000, output_tokens: 1000 }),
  )
})

test("soma as chamadas de um pedido", () => {
  const total = somarChamadas("claude-haiku-5-5", [
    { input_tokens: 2600, output_tokens: 100 },
    { input_tokens: 4900, output_tokens: 1000, cache_read_input_tokens: 10, cache_creation_input_tokens: null },
  ])
  assert.equal(total.chamadas, 2)
  assert.equal(total.tokensDeEntrada, 7500)
  assert.equal(total.tokensDeSaida, 1100)
  assert.equal(total.tokensLidosDoCache, 10)
  assert.equal(total.tokensGravadosNoCache, 0)
  perto(total.custoUsd, (7500 * 0.1 + 1100 * 0.5 + 10 * 0.01) / 1e6)
})

test("o mês da cota segue o fuso da escola", () => {
  // 31/12 às 23h30 em São Paulo já é 1º/01 em UTC, mas ainda é dezembro para a escola
  const mes = mesDaCota(SP, new Date("2027-01-01T02:30:00Z"))
  assert.equal(mes.chave, "2026-12")
  assert.equal(mes.inicio.toISOString(), "2026-12-01T03:00:00.000Z")
  assert.equal(mes.fim.toISOString(), "2027-01-01T03:00:00.000Z")
  assert.equal(mesDaCota(SP, new Date("2027-01-01T03:00:00Z")).chave, "2027-01")
})

test("últimos meses voltam pela virada do ano", () => {
  const meses = ultimosMeses(SP, 3, new Date("2027-02-10T12:00:00Z"))
  assert.deepEqual(meses.map((mes) => mes.chave), ["2027-02", "2027-01", "2026-12"])
  assert.equal(meses[1].fim.toISOString(), meses[0].inicio.toISOString())
})

test("o dia de hoje vai da meia-noite à meia-noite da escola", () => {
  const hoje = diaDeHoje(SP, new Date("2026-12-13T01:00:00Z"))
  assert.equal(hoje.chave, "2026-12-12")
  assert.equal(hoje.inicio.toISOString(), "2026-12-12T03:00:00.000Z")
  assert.equal(hoje.fim.toISOString(), "2026-12-13T03:00:00.000Z")
})

const situacao = (mudancas: Partial<SituacaoDaCota> = {}): SituacaoDaCota => ({
  ativa: true,
  limiteMensal: 2000,
  usadosNoMes: 0,
  usadosHojePelaPessoa: 0,
  renovaEm: new Date("2027-01-01T03:00:00Z"),
  fuso: SP,
  ...mudancas,
})

test("dentro da cota, o pedido segue", () => {
  assert.equal(conferirCota(situacao({ usadosNoMes: 1999 }), "ASSISTANT"), null)
  assert.equal(conferirCota(situacao({ usadosNoMes: 1980 }), "LESSON"), null)
})

test("IA desligada bloqueia com 403", () => {
  const bloqueio = conferirCota(situacao({ ativa: false }), "ASSISTANT")
  assert.equal(bloqueio?.status, 403)
  assert.match(bloqueio!.mensagem, /desligada/)
})

test("cota do mês esgotada bloqueia com 429 e diz quando renova", () => {
  const bloqueio = conferirCota(situacao({ usadosNoMes: 2000 }), "ASSISTANT")
  assert.equal(bloqueio?.status, 429)
  assert.match(bloqueio!.mensagem, /2\.000 usos/)
  assert.match(bloqueio!.mensagem, /01\/01/)
  assert.equal(conferirCota(situacao({ limiteMensal: 0 }), "ASSISTANT")?.status, 429)
})

test("lição não passa quando restam menos usos que o peso dela", () => {
  const bloqueio = conferirCota(situacao({ usadosNoMes: 1985 }), "LESSON")
  assert.equal(bloqueio?.status, 429)
  assert.match(bloqueio!.mensagem, /Restam 15 usos/)
  assert.equal(conferirCota(situacao({ usadosNoMes: 1985 }), "ASSISTANT"), null)
})

test("limite do dia por pessoa bloqueia com 429", () => {
  const limite = PADROES.limiteDiarioPorPessoa
  assert.equal(conferirCota(situacao({ usadosHojePelaPessoa: limite - 1 }), "ASSISTANT"), null)
  const bloqueio = conferirCota(situacao({ usadosHojePelaPessoa: limite }), "ASSISTANT")
  assert.equal(bloqueio?.status, 429)
  assert.match(bloqueio!.mensagem, /por dia/)
})

test("aviso aparece a partir de 90% da cota", () => {
  assert.equal(avisoDeCota({ limiteMensal: 2000, usadosNoMes: 1799 }), null)
  assert.equal(avisoDeCota({ limiteMensal: 2000, usadosNoMes: 1820 }), "Restam 180 usos de IA da escola este mês.")
  assert.equal(avisoDeCota({ limiteMensal: 2000, usadosNoMes: 1999 }), "Resta 1 uso de IA da escola este mês.")
  // Esgotada, quem fala é o bloqueio
  assert.equal(avisoDeCota({ limiteMensal: 2000, usadosNoMes: 2000 }), null)
})

test("porcentagem, cotação e dólar na tela", () => {
  assert.equal(porcentagemUsada(500, 2000), 25)
  assert.equal(porcentagemUsada(2500, 2000), 100)
  assert.equal(porcentagemUsada(0, 0), 100)
  assert.equal(cotacaoDoDolar("5,40"), 5.4)
  assert.equal(cotacaoDoDolar("abc"), PADROES.cotacaoDoDolar)
  assert.equal(cotacaoDoDolar(undefined), PADROES.cotacaoDoDolar)
  assert.equal(dolar(0.41).replace(/\s/g, " "), "US$ 0,41")
  assert.equal(dolar(0.0013).replace(/\s/g, " "), "US$ 0,0013")
  assert.equal(dolar(0).replace(/\s/g, " "), "US$ 0,00")
})
