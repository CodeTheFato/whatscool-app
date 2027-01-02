// Testes do CSV da lista de presença (yarn test:unit): BOM, separador, aspas, fórmulas e datas.
import { test } from "node:test"
import assert from "node:assert/strict"

const { celulaCsv, montarCsv, csvDaPresenca, dataHoraCsv, nomeDoArquivo, CABECALHO_DA_PRESENCA } = await import("./csv")

test("célula simples fica como está; vazio e número também", () => {
  assert.equal(celulaCsv("Lucas Oliveira"), "Lucas Oliveira")
  assert.equal(celulaCsv("1º ano A"), "1º ano A")
  assert.equal(celulaCsv(3), "3")
  assert.equal(celulaCsv(0), "0")
  assert.equal(celulaCsv(null), "")
  assert.equal(celulaCsv(undefined), "")
})

test("ponto e vírgula, aspas e quebras de linha vão entre aspas, com aspas dobradas", () => {
  assert.equal(celulaCsv("Silva; Souza"), '"Silva; Souza"')
  assert.equal(celulaCsv('Maria "Mari" Lima'), '"Maria ""Mari"" Lima"')
  assert.equal(celulaCsv("linha 1\nlinha 2"), '"linha 1\nlinha 2"')
  assert.equal(celulaCsv("linha 1\r\nlinha 2"), '"linha 1\r\nlinha 2"')
  assert.equal(celulaCsv(" com espaço "), '" com espaço "')
  // Vírgula não é separador no Excel em português
  assert.equal(celulaCsv("Costa, Bruno"), "Costa, Bruno")
})

test("texto que o Excel leria como fórmula ganha apóstrofo", () => {
  assert.equal(celulaCsv("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"")
  assert.equal(celulaCsv("+55 11"), "'+55 11")
  assert.equal(celulaCsv("-teste"), "'-teste")
  assert.equal(celulaCsv("@soma"), "'@soma")
})

test("o arquivo começa com BOM, usa ; e termina cada linha com CRLF", () => {
  const csv = montarCsv(["A", "B"], [["x;y", 2], [null, "z"]])
  assert.ok(csv.startsWith("﻿"), "BOM para o Excel ler UTF-8")
  assert.equal(csv, '﻿A;B\r\n"x;y";2\r\n;z\r\n')
})

test("lista de presença com cabeçalho em português, rótulos e data de Brasília", () => {
  const csv = csvDaPresenca({
    prazo: null,
    ultimoLembreteEm: null,
    proximoLembreteEm: null,
    totais: { vao: 1, naoVao: 1, semResposta: 1, pessoas: 3 },
    porTurma: [],
    alunos: [
      { studentId: "1", aluno: "Lucas Oliveira", turma: "1º ano A", resposta: "VOU", pessoas: 3, respondidoPor: "Marcos Oliveira", respondidoEm: "2027-01-06T15:05:00.000Z" },
      { studentId: "2", aluno: "Pedro Santos", turma: "1º ano A", resposta: null, pessoas: 0, respondidoPor: null, respondidoEm: null },
      { studentId: "3", aluno: "Sofia Oliveira", turma: "2º ano B", resposta: "NAO_VOU", pessoas: 0, respondidoPor: "Renata; mãe", respondidoEm: "2027-01-01T02:30:00.000Z" },
    ],
  })
  const linhas = csv.slice(1).split("\r\n")
  assert.equal(linhas[0], CABECALHO_DA_PRESENCA.join(";"))
  assert.equal(linhas[0], "Turma;Aluno;Resposta;Pessoas;Respondido por;Respondido em")
  assert.equal(linhas[1], "1º ano A;Lucas Oliveira;Vai;3;Marcos Oliveira;06/01/2027 12:05")
  assert.equal(linhas[2], "1º ano A;Pedro Santos;Sem resposta;0;;")
  assert.equal(linhas[3], '2º ano B;Sofia Oliveira;Não vai;0;"Renata; mãe";31/12/2026 23:30')
  assert.equal(linhas[4], "", "última linha termina com CRLF")
})

test("data e hora em Brasília, sem vírgula", () => {
  assert.equal(dataHoraCsv("2027-01-06T15:05:00.000Z"), "06/01/2027 12:05")
  assert.equal(dataHoraCsv(null), "")
})

test("nome do arquivo sem acentos nem espaços", () => {
  assert.equal(nomeDoArquivo("Festa Junina — Confirmação!"), "presenca-festa-junina-confirmacao.csv")
  assert.equal(nomeDoArquivo("???"), "presenca.csv")
  assert.ok(nomeDoArquivo("a".repeat(200)).length <= "presenca-.csv".length + 60)
})
