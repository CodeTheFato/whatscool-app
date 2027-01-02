import { test } from "node:test"
import assert from "node:assert/strict"
import { previaDoCartao, type DadosDaPrevia } from "./previaDoCartao"

const base: DadosDaPrevia = {
  autor: "Ana Souza",
  papel: "SECRETARY",
  titulo: "",
  texto: "",
  categoria: "avisos",
  turma: null,
  aluno: null,
  pedeCiente: false,
  permiteResposta: true,
  permiteReacoes: true,
  pedePresenca: false,
  prazoDaPresenca: null,
  agora: new Date("2027-01-05T18:00:00.000Z"),
}

test("a prévia mostra textos de exemplo enquanto a escola não escreveu nada", () => {
  const item = previaDoCartao(base)
  assert.equal(item.titulo, "Título do comunicado")
  assert.equal(item.texto, "O texto do comunicado aparece aqui.")
  assert.equal(item.categoria, "AVISOS")
  assert.equal(item.turma, null)
  assert.equal(item.presenca, null)
  assert.equal(item.reacoes.permitidas, true)
})

test("a prévia com presença: só o dia vale até 23:59 em São Paulo, e um filho de exemplo responde", () => {
  const item = previaDoCartao({ ...base, pedePresenca: true, prazoDaPresenca: "2027-01-10" })
  assert.equal(item.presenca?.prazo, "2027-01-11T02:59:59.000Z")
  assert.deepEqual(item.presenca?.respostas.map((r) => r.aluno), ["Seu filho"])
})

test("a prévia para um aluno mostra o aluno e ignora prazo inválido", () => {
  const item = previaDoCartao({
    ...base,
    aluno: { id: "a1", nome: "Lucas" },
    turma: { id: "t1", nome: "1º ano A" },
    pedePresenca: true,
    prazoDaPresenca: "nao-e-data",
  })
  assert.deepEqual(item.filhos, [{ id: "a1", nome: "Lucas" }])
  assert.equal(item.turma?.nome, "1º ano A")
  assert.equal(item.presenca?.prazo, null)
  assert.equal(item.presenca?.respostas[0].aluno, "Lucas")
})
