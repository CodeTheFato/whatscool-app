// Testes das regras do feed (yarn test:unit): cursor, prazo da presença, dias no horário de
// Brasília, resposta de presença, opções ao publicar, destinatários e resumo das respostas.
import { test } from "node:test"
import assert from "node:assert/strict"

const {
  alunosDoPost,
  codificarCursor,
  decodificarCursor,
  dentroDaFaixa,
  diaEHoraEmSaoPaulo,
  diaEmSaoPaulo,
  faixaDoDia,
  fimDoDiaEmSaoPaulo,
  lembreteRecusado,
  lerChave,
  lerLimite,
  lerOrigem,
  lerPrazoDaPresenca,
  mensagemDeLembreteRecente,
  mensagemDePrazoEncerrado,
  normalizarRespostaDePresenca,
  prazoDaPresenca,
  presencaEncerrada,
  proximoLembrete,
  reacaoValida,
  respostaDoBanco,
  respostaParaOBanco,
  resumirPresenca,
  somarDias,
  tipoDaAtividade,
} = await import("./regras")
const { opcoesParaGravar } = await import("./opcoes")

// ---------------------------------------------------------------------------
// Paginação
// ---------------------------------------------------------------------------

test("o cursor vai e volta igual e é opaco na URL", () => {
  const cursor = { publicadoEm: "2027-01-05T13:45:10.123Z", chave: "atividade:3f1c2b7e-9a0d-4c1e-8f7a-1b2c3d4e5f60" }
  const texto = codificarCursor(cursor)
  assert.match(texto, /^[\w-]+$/, "base64url: sem + / = na URL")
  assert.deepEqual(decodificarCursor(texto), cursor)
})

test("cursor inventado ou adulterado é recusado", () => {
  const valido = codificarCursor({ publicadoEm: "2027-01-05T13:45:10.123Z", chave: "comunicado:abc-123" })
  assert.equal(decodificarCursor("nao-e-um-cursor"), null)
  assert.equal(decodificarCursor(""), null)
  assert.equal(decodificarCursor(valido.slice(0, -3)), null)
  const adulterar = (dados: unknown) => Buffer.from(JSON.stringify(dados)).toString("base64url")
  assert.equal(decodificarCursor(adulterar({ t: "2027-01-05", c: "comunicado:abc" })), null, "data sem hora")
  assert.equal(decodificarCursor(adulterar({ t: "2027-01-05T13:45:10.123Z", c: "aluno:abc" })), null, "origem desconhecida")
  assert.equal(decodificarCursor(adulterar({ t: "2027-01-05T13:45:10.123Z", c: "comunicado:a'; DROP" })), null, "id com caracteres estranhos")
  assert.equal(decodificarCursor(adulterar(["2027-01-05T13:45:10.123Z", "comunicado:abc"])), null)
})

test("limite: 20 por padrão, de 1 a 50", () => {
  assert.equal(lerLimite(null), 20)
  assert.equal(lerLimite(""), 20)
  assert.equal(lerLimite("abc"), 20)
  assert.equal(lerLimite("5"), 5)
  assert.equal(lerLimite("0"), 1)
  assert.equal(lerLimite("-3"), 1)
  assert.equal(lerLimite("500"), 50)
})

test("chave e origem do post", () => {
  assert.deepEqual(lerChave("comunicado:abc-1"), { origem: "comunicado", id: "abc-1" })
  assert.equal(lerChave("turma:abc"), null)
  assert.equal(lerOrigem("atividade"), "atividade")
  assert.equal(lerOrigem("aluno"), null)
})

test("tipos, reações e respostas traduzidos para o contrato", () => {
  assert.equal(tipoDaAtividade("HOMEWORK"), "LICAO")
  assert.equal(tipoDaAtividade("NOTE"), "RECADO")
  assert.equal(tipoDaAtividade("EVENT"), "EVENTO")
  assert.equal(reacaoValida("CORACAO"), true)
  assert.equal(reacaoValida("❤️"), false)
  assert.equal(reacaoValida("toString"), false, "nada herdado do Object")
  assert.equal(reacaoValida(undefined), false)
  assert.equal(respostaDoBanco("ATTENDING"), "VOU")
  assert.equal(respostaDoBanco("NOT_ATTENDING"), "NAO_VOU")
  assert.equal(respostaParaOBanco("VOU"), "ATTENDING")
  assert.equal(respostaParaOBanco("NAO_VOU"), "NOT_ATTENDING")
})

// ---------------------------------------------------------------------------
// Dias no horário de Brasília
// ---------------------------------------------------------------------------

test("o dia muda à meia-noite de Brasília, não à meia-noite UTC", () => {
  assert.equal(diaEmSaoPaulo(new Date("2027-01-01T02:59:59.999Z")), "2026-12-31")
  assert.equal(diaEmSaoPaulo(new Date("2027-01-01T03:00:00.000Z")), "2027-01-01")
})

test("somar dias vira mês e ano", () => {
  assert.equal(somarDias("2026-12-31", 1), "2027-01-01")
  assert.equal(somarDias("2027-02-28", 1), "2027-03-01")
  assert.equal(somarDias("2028-02-28", 1), "2028-02-29")
  assert.equal(somarDias("2027-01-01", -1), "2026-12-31")
})

test("hoje e amanhã no horário de Brasília, nas bordas do dia", () => {
  // 31/12 às 23:30 em Brasília (02:30 UTC do dia 1º)
  const agora = new Date("2027-01-01T02:30:00.000Z")
  const hoje = faixaDoDia(agora, 0)
  const amanha = faixaDoDia(agora, 1)
  assert.equal(hoje.inicio.toISOString(), "2026-12-31T03:00:00.000Z")
  assert.equal(hoje.fim.toISOString(), "2027-01-01T03:00:00.000Z")
  assert.equal(amanha.inicio.toISOString(), "2027-01-01T03:00:00.000Z")
  assert.equal(amanha.fim.toISOString(), "2027-01-02T03:00:00.000Z")

  // Lição para 1º/01 às 00:00 de Brasília: é de amanhã, não de hoje
  const meiaNoite = new Date("2027-01-01T03:00:00.000Z")
  assert.equal(dentroDaFaixa(meiaNoite, amanha), true)
  assert.equal(dentroDaFaixa(meiaNoite, hoje), false)
  // 31/12 às 23:59:59.999 de Brasília: ainda é hoje
  assert.equal(dentroDaFaixa(new Date("2027-01-01T02:59:59.999Z"), hoje), true)
  // Fim de amanhã (exclusivo): já é depois de amanhã
  assert.equal(dentroDaFaixa(amanha.fim, amanha), false)
  assert.equal(dentroDaFaixa(null, hoje), false)
})

test("logo depois da meia-noite de Brasília, hoje já é o dia novo", () => {
  const agora = new Date("2027-01-01T03:00:00.001Z")
  assert.equal(faixaDoDia(agora, 0).inicio.toISOString(), "2027-01-01T03:00:00.000Z")
  assert.equal(faixaDoDia(agora, 1).inicio.toISOString(), "2027-01-02T03:00:00.000Z")
})

// ---------------------------------------------------------------------------
// Prazo da presença
// ---------------------------------------------------------------------------

test("prazo: o do post; sem ele, o dia do evento inteiro; lição e comunicado sem prazo ficam abertos", () => {
  const prazo = new Date("2027-01-10T21:00:00.000Z")
  // Evento do dia 12 (só a data, gravada ao meio-dia UTC): a presença vai até 23:59:59 do dia 12 em Brasília
  const evento = new Date("2027-01-12T12:00:00.000Z")
  assert.equal(prazoDaPresenca({ rsvpDeadline: prazo, tipoDaAtividade: "EVENT", dueDate: evento }), prazo)
  assert.equal(
    prazoDaPresenca({ rsvpDeadline: null, tipoDaAtividade: "EVENT", dueDate: evento })?.toISOString(),
    "2027-01-13T02:59:59.999Z",
  )
  assert.equal(prazoDaPresenca({ rsvpDeadline: null, tipoDaAtividade: "EVENT", dueDate: null }), null)
  assert.equal(prazoDaPresenca({ rsvpDeadline: null, tipoDaAtividade: "HOMEWORK", dueDate: evento }), null)
  assert.equal(prazoDaPresenca({ rsvpDeadline: null }), null)
})

test("evento sem prazo próprio fecha no fim do dia dele em Brasília, não na véspera", () => {
  const prazo = prazoDaPresenca({ rsvpDeadline: null, tipoDaAtividade: "EVENT", dueDate: new Date("2027-01-12T12:00:00.000Z") })
  assert.equal(presencaEncerrada(prazo, new Date("2027-01-12T02:59:59.999Z")), false, "véspera às 23:59: aberta")
  assert.equal(presencaEncerrada(prazo, new Date("2027-01-12T15:00:00.000Z")), false, "no dia do evento, ao meio-dia: aberta")
  assert.equal(presencaEncerrada(prazo, new Date("2027-01-13T02:59:59.999Z")), false, "dia do evento às 23:59:59: aberta")
  assert.equal(presencaEncerrada(prazo, new Date("2027-01-13T03:00:00.000Z")), true, "dia seguinte à 00:00: encerrada")
  // Evento com hora (criado pela API) também vale até o fim do dia dele
  const comHora = prazoDaPresenca({ rsvpDeadline: null, tipoDaAtividade: "EVENT", dueDate: new Date("2027-01-12T22:30:00.000Z") })
  assert.equal(comHora?.toISOString(), "2027-01-13T02:59:59.999Z")
  // Às 00:30 UTC do dia 13 ainda é dia 12 em Brasília
  const tarde = prazoDaPresenca({ rsvpDeadline: null, tipoDaAtividade: "EVENT", dueDate: new Date("2027-01-13T00:30:00.000Z") })
  assert.equal(tarde?.toISOString(), "2027-01-13T02:59:59.999Z")
})

test("fim do dia em Brasília", () => {
  assert.equal(fimDoDiaEmSaoPaulo("2027-01-12").toISOString(), "2027-01-13T02:59:59.999Z")
  assert.equal(fimDoDiaEmSaoPaulo("2026-12-31").toISOString(), "2027-01-01T02:59:59.999Z")
})

test("lição para amanhã e evento de hoje pela data do calendário (gravada ao meio-dia UTC)", () => {
  // 31/12 às 23:30 em Brasília
  const agora = new Date("2027-01-01T02:30:00.000Z")
  assert.equal(dentroDaFaixa(new Date("2027-01-01T12:00:00.000Z"), faixaDoDia(agora, 1)), true, "lição do dia 1º é de amanhã")
  assert.equal(dentroDaFaixa(new Date("2026-12-31T12:00:00.000Z"), faixaDoDia(agora, 0)), true, "evento do dia 31 é de hoje")
  assert.equal(dentroDaFaixa(new Date("2026-12-31T12:00:00.000Z"), faixaDoDia(agora, 1)), false)
  // 1º/01 às 00:00 em Brasília: o dia 1º virou hoje
  const meiaNoite = new Date("2027-01-01T03:00:00.000Z")
  assert.equal(dentroDaFaixa(new Date("2027-01-01T12:00:00.000Z"), faixaDoDia(meiaNoite, 0)), true)
  assert.equal(dentroDaFaixa(new Date("2027-01-02T12:00:00.000Z"), faixaDoDia(meiaNoite, 1)), true)
})

test("encerrada só depois do prazo", () => {
  const prazo = new Date("2027-01-10T21:00:00.000Z")
  assert.equal(presencaEncerrada(prazo, new Date("2027-01-10T20:59:59.999Z")), false)
  assert.equal(presencaEncerrada(prazo, prazo), false, "no instante do prazo ainda dá")
  assert.equal(presencaEncerrada(prazo, new Date("2027-01-10T21:00:00.001Z")), true)
  assert.equal(presencaEncerrada(null, new Date("2099-01-01T00:00:00.000Z")), false, "sem prazo nunca encerra")
})

test("mensagem de prazo encerrado em horário de Brasília", () => {
  assert.equal(
    mensagemDePrazoEncerrado(new Date("2027-01-10T21:00:00.000Z")),
    "O prazo para confirmar a presença terminou em 10/01/2027 às 18:00",
  )
})

test("prazo enviado ao publicar: vazio, só a data, data e hora, inválido ou no passado", () => {
  const agora = new Date("2027-01-05T12:00:00.000Z")
  assert.deepEqual(lerPrazoDaPresenca(undefined, agora), { prazo: null })
  assert.deepEqual(lerPrazoDaPresenca(null, agora), { prazo: null })
  assert.deepEqual(lerPrazoDaPresenca("  ", agora), { prazo: null })

  const soData = lerPrazoDaPresenca("2027-01-10", agora)
  assert.ok("prazo" in soData && soData.prazo)
  assert.equal(soData.prazo.toISOString(), "2027-01-11T02:59:59.999Z", "até o fim do dia 10 em Brasília")

  const comHora = lerPrazoDaPresenca("2027-01-10T18:00:00-03:00", agora)
  assert.ok("prazo" in comHora && comHora.prazo)
  assert.equal(comHora.prazo.toISOString(), "2027-01-10T21:00:00.000Z")

  assert.deepEqual(lerPrazoDaPresenca("amanhã", agora), { erro: "Prazo da presença inválido" })
  assert.deepEqual(lerPrazoDaPresenca(123, agora), { erro: "Prazo da presença inválido" })
  assert.deepEqual(lerPrazoDaPresenca("2027-01-04", agora), { erro: "O prazo da presença já passou" })
  // Hoje ainda vale (até o fim do dia)
  assert.ok("prazo" in lerPrazoDaPresenca("2027-01-05", agora))
})

// ---------------------------------------------------------------------------
// Lembrete de presença
// ---------------------------------------------------------------------------

test("um lembrete a cada 24 horas", () => {
  const ultimo = new Date("2027-01-01T21:00:00.000Z")
  assert.equal(proximoLembrete(null, ultimo), null, "nunca saiu: pode enviar")
  assert.equal(proximoLembrete(ultimo, new Date("2027-01-01T21:00:01.000Z"))?.toISOString(), "2027-01-02T21:00:00.000Z")
  assert.equal(proximoLembrete(ultimo, new Date("2027-01-02T20:59:59.999Z"))?.toISOString(), "2027-01-02T21:00:00.000Z")
  assert.equal(proximoLembrete(ultimo, new Date("2027-01-02T21:00:00.000Z")), null, "24 horas depois: pode enviar")
  assert.equal(proximoLembrete(ultimo, new Date("2027-01-05T00:00:00.000Z")), null)
})

test("mensagem do lembrete recente em horário de Brasília", () => {
  assert.equal(diaEHoraEmSaoPaulo(new Date("2027-01-01T21:05:00.000Z")), "01/01 às 18:05")
  assert.equal(diaEHoraEmSaoPaulo(new Date("2027-01-01T02:30:00.000Z")), "31/12 às 23:30")
  assert.equal(
    mensagemDeLembreteRecente(new Date("2027-01-01T21:00:00.000Z"), new Date("2027-01-02T21:00:00.000Z")),
    "Um lembrete já foi enviado em 01/01 às 18:00. O próximo pode sair a partir de 02/01 às 18:00.",
  )
})

test("segundo lembrete em menos de 24 horas é recusado (409) com as datas em Brasília", () => {
  const ultimo = new Date("2027-01-01T21:00:00.000Z")
  assert.equal(lembreteRecusado(null, ultimo), null, "primeiro lembrete sai")
  assert.equal(
    lembreteRecusado(ultimo, new Date("2027-01-02T09:00:00.000Z")),
    "Um lembrete já foi enviado em 01/01 às 18:00. O próximo pode sair a partir de 02/01 às 18:00.",
  )
  assert.equal(lembreteRecusado(ultimo, new Date("2027-01-02T21:00:00.000Z")), null, "24 horas depois sai")
})

test("o resumo da presença diz o último lembrete e quando o próximo pode sair", () => {
  const ultimo = new Date("2027-01-01T21:00:00.000Z")
  const recente = resumirPresenca(null, [], [], ultimo, new Date("2027-01-02T10:00:00.000Z"))
  assert.equal(recente.ultimoLembreteEm, "2027-01-01T21:00:00.000Z")
  assert.equal(recente.proximoLembreteEm, "2027-01-02T21:00:00.000Z")
  const antigo = resumirPresenca(null, [], [], ultimo, new Date("2027-01-03T10:00:00.000Z"))
  assert.equal(antigo.ultimoLembreteEm, "2027-01-01T21:00:00.000Z")
  assert.equal(antigo.proximoLembreteEm, null, "já pode enviar")
})

// ---------------------------------------------------------------------------
// Resposta de presença
// ---------------------------------------------------------------------------

test("VOU pede de 1 a 10 pessoas; NAO_VOU grava 0", () => {
  assert.deepEqual(normalizarRespostaDePresenca({ studentId: "a1", resposta: "VOU", pessoas: 3 }), {
    studentId: "a1",
    resposta: "VOU",
    pessoas: 3,
  })
  assert.deepEqual(normalizarRespostaDePresenca({ studentId: "a1", resposta: "VOU", pessoas: 1 }), {
    studentId: "a1",
    resposta: "VOU",
    pessoas: 1,
  })
  assert.ok("pessoas" in normalizarRespostaDePresenca({ studentId: "a1", resposta: "VOU", pessoas: 10 }))
  assert.deepEqual(normalizarRespostaDePresenca({ studentId: "a1", resposta: "NAO_VOU", pessoas: 4 }), {
    studentId: "a1",
    resposta: "NAO_VOU",
    pessoas: 0,
  })
  assert.deepEqual(normalizarRespostaDePresenca({ studentId: "a1", resposta: "NAO_VOU" }), {
    studentId: "a1",
    resposta: "NAO_VOU",
    pessoas: 0,
  })

  for (const pessoas of [0, 11, -1, 2.5, "3", null, undefined]) {
    const resultado = normalizarRespostaDePresenca({ studentId: "a1", resposta: "VOU", pessoas })
    assert.ok("erro" in resultado, `pessoas=${String(pessoas)} deve ser recusado`)
    assert.match(resultado.erro, /de 1 a 10/)
  }
  assert.deepEqual(normalizarRespostaDePresenca({ resposta: "VOU", pessoas: 1 }), { erro: "Informe o aluno" })
  assert.deepEqual(normalizarRespostaDePresenca({ studentId: "a1", resposta: "TALVEZ" }), {
    erro: "A resposta deve ser VOU ou NAO_VOU",
  })
  assert.deepEqual(normalizarRespostaDePresenca(null), { erro: "Informe o aluno" })
})

// ---------------------------------------------------------------------------
// Opções ao publicar
// ---------------------------------------------------------------------------

test("opções ao publicar: padrões, prazo só com presença e erros em português", () => {
  const agora = new Date("2027-01-05T12:00:00.000Z")
  assert.deepEqual(opcoesParaGravar({}, agora), { allowReactions: true, requestsRsvp: false, rsvpDeadline: null })
  assert.deepEqual(opcoesParaGravar({ title: "x", permiteReacoes: false }, agora), {
    allowReactions: false,
    requestsRsvp: false,
    rsvpDeadline: null,
  })
  assert.deepEqual(opcoesParaGravar({ pedePresenca: false, prazoDaPresenca: "2027-01-10" }, agora), {
    allowReactions: true,
    requestsRsvp: false,
    rsvpDeadline: null,
  })
  assert.deepEqual(opcoesParaGravar({ pedePresenca: true, prazoDaPresenca: "" }, agora), {
    allowReactions: true,
    requestsRsvp: true,
    rsvpDeadline: null,
  })
  const comPrazo = opcoesParaGravar({ pedePresenca: true, prazoDaPresenca: "2027-01-10T18:00:00-03:00" }, agora)
  assert.ok("rsvpDeadline" in comPrazo)
  assert.equal(comPrazo.rsvpDeadline?.toISOString(), "2027-01-10T21:00:00.000Z")
  assert.deepEqual(opcoesParaGravar({ pedePresenca: true, prazoDaPresenca: "2027-01-01" }, agora), {
    erro: "O prazo da presença já passou",
  })
  assert.deepEqual(opcoesParaGravar({ pedePresenca: "sim" }, agora), { erro: "pedePresenca deve ser verdadeiro ou falso" })
})

// ---------------------------------------------------------------------------
// Destinatários e resumo
// ---------------------------------------------------------------------------

const alunos = [
  { id: "lucas", classId: "1A" },
  { id: "sofia", classId: "2B" },
  { id: "sem-turma", classId: null },
]

test("quem o post alcança: escola toda, turma, aluno e as turmas do evento", () => {
  const ids = (lista: { id: string }[]) => lista.map((a) => a.id)
  assert.deepEqual(ids(alunosDoPost({ origem: "comunicado", audienceType: "ALL_SCHOOL", classId: null, studentId: null }, alunos)), [
    "lucas",
    "sofia",
    "sem-turma",
  ])
  assert.deepEqual(ids(alunosDoPost({ origem: "comunicado", audienceType: "CLASS", classId: "2B", studentId: null }, alunos)), ["sofia"])
  assert.deepEqual(ids(alunosDoPost({ origem: "comunicado", audienceType: "STUDENT", classId: null, studentId: "lucas" }, alunos)), [
    "lucas",
  ])
  assert.deepEqual(ids(alunosDoPost({ origem: "comunicado", audienceType: "CUSTOM", classId: null, studentId: null }, alunos)), [])
  assert.deepEqual(ids(alunosDoPost({ origem: "atividade", turmas: ["1A", "2B"] }, alunos)), ["lucas", "sofia"])
  assert.deepEqual(ids(alunosDoPost({ origem: "atividade", turmas: ["3C"] }, alunos)), [])
})

test("resumo da presença: totais, por turma, ordem e quem respondeu depois de sair da turma", () => {
  const em = new Date("2027-01-06T15:00:00.000Z")
  const resumo = resumirPresenca(
    new Date("2027-01-10T21:00:00.000Z"),
    [
      { studentId: "pedro", aluno: "Pedro Santos", turmaId: "1A", turma: "1º ano A" },
      { studentId: "lucas", aluno: "Lucas Oliveira", turmaId: "1A", turma: "1º ano A" },
      { studentId: "sofia", aluno: "Sofia Oliveira", turmaId: "2B", turma: "2º ano B" },
      { studentId: "helena", aluno: "Helena Ribeiro", turmaId: "2B", turma: "2º ano B" },
    ],
    [
      { studentId: "lucas", aluno: "Lucas Oliveira", turmaId: "1A", turma: "1º ano A", resposta: "VOU", pessoas: 3, respondidoPor: "Marcos", respondidoEm: em },
      { studentId: "sofia", aluno: "Sofia Oliveira", turmaId: "2B", turma: "2º ano B", resposta: "NAO_VOU", pessoas: 0, respondidoPor: "Renata", respondidoEm: em },
      // Respondeu e mudou de turma: continua na lista
      { studentId: "davi", aluno: "Davi Martins", turmaId: "10A", turma: "10º ano A", resposta: "VOU", pessoas: 2, respondidoPor: "Aline", respondidoEm: em },
    ],
  )
  assert.equal(resumo.prazo, "2027-01-10T21:00:00.000Z")
  assert.deepEqual(resumo.totais, { vao: 2, naoVao: 1, semResposta: 2, pessoas: 5 })
  assert.deepEqual(
    resumo.porTurma.map((t) => [t.turma, t.vao, t.naoVao, t.semResposta, t.pessoas]),
    [
      ["1º ano A", 1, 0, 1, 3],
      ["2º ano B", 0, 1, 1, 0],
      ["10º ano A", 1, 0, 0, 2],
    ],
    "turmas em ordem natural (2º antes de 10º)",
  )
  assert.deepEqual(
    resumo.alunos.map((a) => a.aluno),
    ["Lucas Oliveira", "Pedro Santos", "Helena Ribeiro", "Sofia Oliveira", "Davi Martins"],
  )
  const lucas = resumo.alunos.find((a) => a.studentId === "lucas")!
  assert.deepEqual(lucas, {
    studentId: "lucas",
    aluno: "Lucas Oliveira",
    turma: "1º ano A",
    resposta: "VOU",
    pessoas: 3,
    respondidoPor: "Marcos",
    respondidoEm: "2027-01-06T15:00:00.000Z",
  })
  assert.equal(resumo.alunos.find((a) => a.studentId === "pedro")!.respondidoPor, null)
})

test("resumo sem destinatários nem respostas", () => {
  assert.deepEqual(resumirPresenca(null, [], []), {
    prazo: null,
    ultimoLembreteEm: null,
    proximoLembreteEm: null,
    totais: { vao: 0, naoVao: 0, semResposta: 0, pessoas: 0 },
    porTurma: [],
    alunos: [],
  })
})
