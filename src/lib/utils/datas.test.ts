// Testes das datas (yarn test:unit): a data sem hora do campo de data das telas mostra o mesmo dia
// no horário de Brasília e na grade do calendário (data UTC).
import { test } from "node:test"
import assert from "node:assert/strict"

const { ehSoData, formatarData, formatarDiaDaSemana, lerDataDaAtividade } = await import("./datas")

test("só a data vira 12:00 UTC do mesmo dia (09:00 em Brasília)", () => {
  const data = lerDataDaAtividade("2027-01-10")
  assert.equal(data.toISOString(), "2027-01-10T12:00:00.000Z")
  assert.equal(formatarData(data), "10/01/2027", "horário de Brasília: o dia certo, não a véspera")
  assert.equal(data.toISOString().split("T")[0], "2027-01-10", "grade do calendário (data UTC): o mesmo dia")
  assert.equal(formatarDiaDaSemana(data), "dom., 10/01")
})

test("virada de mês e de ano continuam no dia escolhido", () => {
  assert.equal(formatarData(lerDataDaAtividade("2026-12-31")), "31/12/2026")
  assert.equal(formatarData(lerDataDaAtividade("2027-01-01")), "01/01/2027")
  assert.equal(formatarData(lerDataDaAtividade("2028-02-29")), "29/02/2028")
})

test("espaços em volta não atrapalham; data e hora ISO ficam como vieram", () => {
  assert.equal(lerDataDaAtividade(" 2027-01-10 ").toISOString(), "2027-01-10T12:00:00.000Z")
  assert.equal(lerDataDaAtividade("2027-01-10T18:30:00-03:00").toISOString(), "2027-01-10T21:30:00.000Z")
  assert.equal(lerDataDaAtividade("2027-01-10T00:00:00.000Z").toISOString(), "2027-01-10T00:00:00.000Z")
  assert.ok(Number.isNaN(lerDataDaAtividade("amanhã").getTime()))
})

test("reconhece só a data", () => {
  assert.equal(ehSoData("2027-01-10"), true)
  assert.equal(ehSoData(" 2027-01-10 "), true)
  assert.equal(ehSoData("2027-01-10T12:00:00Z"), false)
  assert.equal(ehSoData("10/01/2027"), false)
  assert.equal(ehSoData(""), false)
})
