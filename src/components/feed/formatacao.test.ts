// Testes dos textos do feed (yarn test:unit).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  diaRelativo,
  formatarDataCompleta,
  formatarDiaCurto,
  formatarDiaEHora,
  formatarDiaPorExtenso,
  listaDeNomes,
  partesDoTexto,
  primeiroNome,
  saudacao,
  tempoRelativo,
} from "./formatacao"

// 01/01/2027 15:00 em Brasília (UTC-3, sem horário de verão)
const AGORA = Date.parse("2027-01-01T18:00:00.000Z")
const antes = (ms: number) => new Date(AGORA - ms).toISOString()
const MIN = 60_000
const H = 60 * MIN

test("tempo relativo: minutos e horas, como nas redes sociais", () => {
  assert.equal(tempoRelativo(antes(20_000), AGORA), "agora")
  // Relógio do aparelho um pouco atrasado: post "do futuro" é agora
  assert.equal(tempoRelativo(new Date(AGORA + 30_000).toISOString(), AGORA), "agora")
  assert.equal(tempoRelativo(antes(5 * MIN), AGORA), "há 5 min")
  assert.equal(tempoRelativo(antes(59 * MIN), AGORA), "há 59 min")
  assert.equal(tempoRelativo(antes(2 * H), AGORA), "há 2 h")
  assert.equal(tempoRelativo(antes(23 * H), AGORA), "há 23 h")
})

test("tempo relativo: depois de um dia, ontem e a data", () => {
  // 31/12/2026 às 08:00 em Brasília: 31 horas antes, no dia anterior
  assert.equal(tempoRelativo("2026-12-31T11:00:00.000Z", AGORA), "ontem")
  // Outro ano: data completa
  assert.equal(tempoRelativo("2026-12-20T15:00:00.000Z", AGORA), "20/12/2026")
  const depois = Date.parse("2027-03-15T18:00:00.000Z")
  assert.equal(tempoRelativo("2027-01-12T15:00:00.000Z", depois), "12 de jan.")
  assert.equal(tempoRelativo("2027-03-02T15:00:00.000Z", depois), "2 de mar.")
})

test("o dia vale pelo calendário de Brasília, não pelo UTC", () => {
  // 02/01 às 01:00 UTC ainda é 01/01 às 22:00 em Brasília
  assert.equal(formatarDiaCurto("2027-01-02T01:00:00.000Z"), "sex., 01/01")
  assert.equal(formatarDiaEHora("2027-01-11T02:59:00.000Z"), "dom., 10/01 às 23:59")
  assert.equal(formatarDataCompleta("2027-01-01T17:30:00.000Z"), "sexta-feira, 1 de janeiro de 2027 às 14:30")
  assert.equal(formatarDiaPorExtenso(AGORA), "sexta-feira, 1 de janeiro")
})

test("dia relativo para entrega e evento", () => {
  // Datas de atividade gravadas ao meio-dia UTC (docs/domain/feed.md)
  assert.equal(diaRelativo("2027-01-01T12:00:00.000Z", AGORA), "hoje")
  assert.equal(diaRelativo("2027-01-02T12:00:00.000Z", AGORA), "amanhã")
  assert.equal(diaRelativo("2026-12-31T12:00:00.000Z", AGORA), "ontem")
  assert.equal(diaRelativo("2027-01-10T12:00:00.000Z", AGORA), "dom., 10/01")
})

test("saudação pela hora de Brasília", () => {
  assert.equal(saudacao(Date.parse("2027-01-01T11:00:00.000Z")), "Bom dia") // 08:00
  assert.equal(saudacao(AGORA), "Boa tarde") // 15:00
  assert.equal(saudacao(Date.parse("2027-01-01T23:30:00.000Z")), "Boa noite") // 20:30
  assert.equal(saudacao(Date.parse("2027-01-01T05:00:00.000Z")), "Boa noite") // 02:00
})

test("nomes", () => {
  assert.equal(primeiroNome("  Lucas Oliveira "), "Lucas")
  assert.equal(listaDeNomes([]), "")
  assert.equal(listaDeNomes(["Lucas"]), "Lucas")
  assert.equal(listaDeNomes(["Lucas", "Sofia"]), "Lucas e Sofia")
  assert.equal(listaDeNomes(["Lucas", "Sofia", "Ana"]), "Lucas, Sofia e Ana")
})

test("links no texto viram pedaços separados, sem tocar no resto", () => {
  assert.deepEqual(partesDoTexto("Sem link nenhum.\nSegunda linha"), [{ tipo: "texto", valor: "Sem link nenhum.\nSegunda linha" }])
  assert.deepEqual(partesDoTexto("Veja https://escola.com.br/calendario."), [
    { tipo: "texto", valor: "Veja " },
    { tipo: "link", valor: "https://escola.com.br/calendario", href: "https://escola.com.br/calendario" },
    { tipo: "texto", valor: "." },
  ])
  assert.deepEqual(partesDoTexto("(www.escola.com.br) e fim"), [
    { tipo: "texto", valor: "(" },
    { tipo: "link", valor: "www.escola.com.br", href: "https://www.escola.com.br" },
    { tipo: "texto", valor: ") e fim" },
  ])
  // Parêntese que faz parte do endereço fica no link
  assert.equal(partesDoTexto("https://pt.wikipedia.org/wiki/Recreio_(escola)")[0].valor, "https://pt.wikipedia.org/wiki/Recreio_(escola)")
})

test("só http e https viram link; HTML continua texto", () => {
  const partes = partesDoTexto('javascript:alert(1) <a href="x">oi</a> <script>alert(1)</script>')
  assert.deepEqual(partes, [{ tipo: "texto", valor: 'javascript:alert(1) <a href="x">oi</a> <script>alert(1)</script>' }])
  const comAspas = partesDoTexto('https://a.com/"onmouseover="alert(1)')
  assert.equal(comAspas[0].tipo, "link")
  assert.equal(comAspas[0].valor, "https://a.com/")
  assert.ok(partesDoTexto("www. sozinho").every((p) => p.tipo === "texto"))
})
