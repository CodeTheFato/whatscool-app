// Testes das regras das telas de interação da escola (yarn test:unit).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  ajudaDoPrazo,
  contarPorFiltro,
  erroDoPrazo,
  estadoDoLembrete,
  filtrarAlunos,
  leitura,
  numerosDaPresenca,
  porcentagens,
  prazoParaAPI,
  publicoDoPost,
  quandoFoi,
  reacoesEmOrdem,
  resultadoDoLembrete,
  resumoDaPresencaEmTexto,
  situacaoDaPresenca,
} from "./regras"

// 05/01/2027, 15:00 em Brasília
const agora = new Date("2027-01-05T18:00:00.000Z")

test("o prazo vai para a API como o servidor espera", () => {
  assert.equal(prazoParaAPI({ data: "", hora: "" }), null)
  assert.equal(prazoParaAPI({ data: "  ", hora: "18:00" }), null)
  // Só o dia: o servidor lê como 23:59 desse dia em Brasília
  assert.equal(prazoParaAPI({ data: "2027-01-10", hora: "" }), "2027-01-10")
  // Dia e hora: o instante em Brasília (UTC-3)
  assert.equal(prazoParaAPI({ data: "2027-01-10", hora: "18:00" }), "2027-01-10T21:00:00.000Z")
  assert.equal(prazoParaAPI({ data: "2027-01-10", hora: "00:30" }), "2027-01-10T03:30:00.000Z")
  // Hora incompleta é ignorada
  assert.equal(prazoParaAPI({ data: "2027-01-10", hora: "18" }), "2027-01-10")
})

test("prazo no passado, sem dia ou depois do evento é recusado na tela", () => {
  assert.equal(erroDoPrazo({ data: "", hora: "" }, agora), null)
  assert.equal(erroDoPrazo({ data: "", hora: "10:00" }, agora), "Escolha também o dia do prazo")
  assert.match(erroDoPrazo({ data: "2027-01-04", hora: "" }, agora)!, /já passou/)
  // Hoje vale até o fim do dia, mas uma hora de hoje que já passou não
  assert.equal(erroDoPrazo({ data: "2027-01-05", hora: "" }, agora), null)
  assert.match(erroDoPrazo({ data: "2027-01-05", hora: "14:59" }, agora)!, /já passou/)
  assert.equal(erroDoPrazo({ data: "2027-01-05", hora: "15:01" }, agora), null)
  // Evento no dia 10: o prazo pode ir até 23:59 do dia 10
  assert.equal(erroDoPrazo({ data: "2027-01-10", hora: "" }, agora, "2027-01-10"), null)
  assert.equal(erroDoPrazo({ data: "2027-01-10", hora: "23:59" }, agora, "2027-01-10"), null)
  assert.equal(erroDoPrazo({ data: "2027-01-11", hora: "" }, agora, "2027-01-10"), "O prazo precisa terminar até o dia do evento")
})

test("a ajuda do prazo diz até quando as famílias respondem", () => {
  assert.equal(ajudaDoPrazo({ data: "2027-01-10", hora: "" }), "As famílias respondem até 23:59 de 10/01.")
  assert.equal(ajudaDoPrazo({ data: "2027-01-10", hora: "18:00" }), "As famílias respondem até 10/01 às 18:00.")
  assert.equal(ajudaDoPrazo({ data: "", hora: "" }, "2027-02-03"), "Sem prazo, vale até o fim do dia do evento (03/02 às 23:59).")
  assert.equal(ajudaDoPrazo({ data: "", hora: "" }), "Sem prazo, as famílias podem responder a qualquer momento.")
})

test("a presença mostra se está aberta ou encerrada, no horário de Brasília", () => {
  assert.deepEqual(situacaoDaPresenca(null, agora), { encerrada: false, texto: "Sem prazo para responder" })
  assert.deepEqual(situacaoDaPresenca("2027-01-11T02:59:59.999Z", agora), { encerrada: false, texto: "Aberta até 10/01 às 23:59" })
  assert.deepEqual(situacaoDaPresenca("2027-01-05T12:00:00.000Z", agora), { encerrada: true, texto: "Encerrada em 05/01 às 09:00" })
})

test("as porcentagens somam 100 e zero fica zero", () => {
  assert.deepEqual(porcentagens([1, 1, 1]), [34, 33, 33])
  assert.deepEqual(porcentagens([2, 1, 0]), [67, 33, 0])
  assert.deepEqual(porcentagens([0, 0, 0]), [0, 0, 0])
  assert.deepEqual(porcentagens([5, 0, 15]), [25, 0, 75])
  for (const valores of [[3, 7, 11], [1, 2, 3, 4], [9, 1, 1]]) {
    assert.equal(porcentagens(valores).reduce((a, b) => a + b, 0), 100)
  }
})

test("os números dos cartões de presença", () => {
  const numeros = numerosDaPresenca({ vao: 2, naoVao: 1, semResposta: 17, pessoas: 5 })
  assert.deepEqual(numeros, {
    alunos: 20,
    responderam: 3,
    vao: 2,
    naoVao: 1,
    semResposta: 17,
    pessoas: 5,
    pct: { vao: 10, naoVao: 5, semResposta: 85 },
  })
  assert.equal(resumoDaPresencaEmTexto({ vao: 1, naoVao: 2, semResposta: 0, pessoas: 3 }), "1 vai · 2 não vão · 0 sem resposta")
  assert.equal(resumoDaPresencaEmTexto({ vao: 3, naoVao: 1, semResposta: 4, pessoas: 7 }), "3 vão · 1 não vai · 4 sem resposta")
})

const alunos = [
  { studentId: "1", aluno: "João Pereira", turma: "1º ano A", resposta: "VOU" as const, pessoas: 3, respondidoPor: "Ana Pereira", respondidoEm: "2027-01-04T12:00:00.000Z" },
  { studentId: "2", aluno: "Laura Costa", turma: "1º ano A", resposta: "NAO_VOU" as const, pessoas: 0, respondidoPor: "Bruno Costa", respondidoEm: "2027-01-04T13:00:00.000Z" },
  { studentId: "3", aluno: "Pedro Santos", turma: "2º ano B", resposta: null, pessoas: 0, respondidoPor: null, respondidoEm: null },
]

test("a lista de alunos filtra pela resposta e busca sem acento", () => {
  assert.deepEqual(filtrarAlunos(alunos, "todos", "").map((a) => a.studentId), ["1", "2", "3"])
  assert.deepEqual(filtrarAlunos(alunos, "vao", "").map((a) => a.studentId), ["1"])
  assert.deepEqual(filtrarAlunos(alunos, "naoVao", "").map((a) => a.studentId), ["2"])
  assert.deepEqual(filtrarAlunos(alunos, "semResposta", "").map((a) => a.studentId), ["3"])
  assert.deepEqual(filtrarAlunos(alunos, "todos", "joao").map((a) => a.studentId), ["1"])
  assert.deepEqual(filtrarAlunos(alunos, "todos", "2º ANO").map((a) => a.studentId), ["3"])
  // Também por quem respondeu
  assert.deepEqual(filtrarAlunos(alunos, "todos", "bruno").map((a) => a.studentId), ["2"])
  assert.deepEqual(filtrarAlunos(alunos, "vao", "laura"), [])
  assert.deepEqual(contarPorFiltro(alunos), { todos: 3, vao: 1, naoVao: 1, semResposta: 1 })
})

test("o lembrete fica desligado por 24 horas, depois do prazo e quando todos responderam", () => {
  const totais = { vao: 1, naoVao: 0, semResposta: 4, pessoas: 2 }
  assert.deepEqual(estadoDoLembrete({ prazo: null, ultimoLembreteEm: null, proximoLembreteEm: null, totais }, agora), {
    podeEnviar: true,
    aviso: null,
  })
  assert.deepEqual(
    estadoDoLembrete(
      { prazo: null, ultimoLembreteEm: "2027-01-05T12:00:00.000Z", proximoLembreteEm: "2027-01-06T12:00:00.000Z", totais },
      agora,
    ),
    { podeEnviar: false, aviso: "Último lembrete em 05/01 às 09:00 · o próximo pode sair a partir de 06/01 às 09:00" },
  )
  // Passaram 24 horas: o servidor manda proximoLembreteEm null
  assert.deepEqual(
    estadoDoLembrete({ prazo: null, ultimoLembreteEm: "2027-01-03T12:00:00.000Z", proximoLembreteEm: null, totais }, agora),
    { podeEnviar: true, aviso: "Último lembrete em 03/01 às 09:00" },
  )
  assert.equal(
    estadoDoLembrete({ prazo: "2027-01-05T12:00:00.000Z", ultimoLembreteEm: null, proximoLembreteEm: null, totais }, agora).podeEnviar,
    false,
  )
  assert.deepEqual(
    estadoDoLembrete({ prazo: null, ultimoLembreteEm: null, proximoLembreteEm: null, totais: { ...totais, semResposta: 0 } }, agora),
    { podeEnviar: false, aviso: "Todas as famílias já responderam." },
  )
})

test("o resultado do lembrete explica quando nada saiu", () => {
  assert.match(resultadoDoLembrete({ enviados: 3, motivo: null }), /^Lembrete enviado: 3 mensagens de WhatsApp/)
  assert.match(resultadoDoLembrete({ enviados: 1, motivo: null }), /^Lembrete enviado: 1 mensagem de WhatsApp/)
  assert.equal(resultadoDoLembrete({ enviados: 0, motivo: "SEM_PENDENTES" }), "Nenhuma mensagem saiu: todas as famílias já responderam.")
  assert.match(resultadoDoLembrete({ enviados: 0, motivo: "ESCOLA_EM_IMPLANTACAO" }), /escola ainda está em implantação/)
  assert.match(resultadoDoLembrete({ enviados: 0, motivo: "SEM_CELULAR" }), /não têm celular cadastrado/)
  assert.match(resultadoDoLembrete({ enviados: 0, motivo: "ENVIO_INATIVO" }), /não está ativo neste ambiente/)
  assert.match(resultadoDoLembrete({ enviados: 0, motivo: "FALHA_NO_ENVIO" }), /Tente de novo/)
})

test("o público, a data e a leitura do post no acompanhamento", () => {
  assert.equal(publicoDoPost({ tipo: "COMUNICADO", turma: null }), "Escola toda")
  assert.equal(publicoDoPost({ tipo: "EVENTO", turma: null }), "Várias turmas")
  assert.equal(publicoDoPost({ tipo: "LICAO", turma: { nome: "1º ano A" } }), "1º ano A")

  assert.equal(quandoFoi("2027-01-05T12:30:00.000Z", agora), "Hoje às 09:30")
  // 01:00 de 05/01 em UTC ainda é 04/01 em Brasília
  assert.equal(quandoFoi("2027-01-05T01:00:00.000Z", agora), "Ontem às 22:00")
  assert.equal(quandoFoi("2027-01-02T12:30:00.000Z", agora), "02/01 às 09:30")
  assert.equal(quandoFoi("2026-12-20T12:30:00.000Z", agora), "20/12/2026")

  assert.deepEqual(leitura({ destinatarios: 30, leram: 12 }), { texto: "12 de 30", pct: 40 })
  assert.deepEqual(leitura({ destinatarios: 0, leram: 0 }), { texto: "0 de 0", pct: 0 })
})

test("as reações vêm da mais usada para a menos usada", () => {
  assert.deepEqual(
    reacoesEmOrdem({ PALMAS: 2, CORACAO: 2, RISO: 5, UAU: 0 }).map((r) => `${r.reacao}:${r.total}`),
    ["RISO:5", "CORACAO:2", "PALMAS:2"],
  )
  assert.deepEqual(reacoesEmOrdem({}), [])
})
