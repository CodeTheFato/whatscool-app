// Testes do agrupamento de eventos por envio (yarn test:unit).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  agruparPorEnvio,
  leiturasDoEnvio,
  nomeDasTurmas,
  primeiraLeitura,
  todasAsTurmas,
  turmasDoEnvio,
  type Turma,
} from "./envio"

const turma = (id: string, name: string): Turma => ({ id, name, grade: "" })
const INFANTIL = turma("t1", "Infantil 5")
const PRIMEIRO = turma("t2", "1º ano A")
const SEGUNDO = turma("t3", "2º ano B")

test("registros do mesmo envio viram um item, na ordem do primeiro", () => {
  const registros = [
    { id: "lição", groupId: null },
    { id: "feira-1", groupId: "g1" },
    { id: "feira-2", groupId: "g1" },
    { id: "reunião", groupId: null },
    { id: "feira-3", groupId: "g1" },
  ]
  const envios = agruparPorEnvio(registros)
  assert.deepEqual(
    envios.map((envio) => envio.map((r) => r.id)),
    [["lição"], ["feira-1", "feira-2", "feira-3"], ["reunião"]],
  )
})

test("registros sem grupo nunca se juntam, mesmo com o mesmo título", () => {
  const envios = agruparPorEnvio([
    { id: "a", groupId: null },
    { id: "b", groupId: null },
  ])
  assert.equal(envios.length, 2)
})

test("turmas do envio sem repetir e em ordem", () => {
  const turmas = turmasDoEnvio([{ class: SEGUNDO }, { class: INFANTIL }, { class: PRIMEIRO }, { class: SEGUNDO }, { class: null }])
  assert.deepEqual(
    turmas.map((t) => t.name),
    ["1º ano A", "2º ano B", "Infantil 5"],
  )
})

test("responsável com filhos em duas turmas conta uma vez", () => {
  const ontem = new Date("2026-12-13T12:00:00Z")
  const destinatarios = [
    { userId: "mãe", readAt: null }, // turma do filho mais novo: ainda não abriu
    { userId: "mãe", readAt: ontem }, // turma do mais velho: abriu
    { userId: "pai", readAt: null },
    { userId: "avó", readAt: ontem },
  ]
  assert.deepEqual(leiturasDoEnvio(destinatarios), { totalRecipients: 3, readCount: 2 })
})

test("primeira leitura entre os registros do envio", () => {
  const cedo = new Date("2026-12-13T08:00:00Z")
  const tarde = new Date("2026-12-13T18:00:00Z")
  assert.equal(primeiraLeitura([null, tarde, undefined, cedo]), cedo)
  assert.equal(primeiraLeitura([null, undefined]), null)
  assert.equal(primeiraLeitura([]), null)
})

test("nome curto das turmas para cartões e painéis", () => {
  assert.equal(nomeDasTurmas([]), "")
  assert.equal(nomeDasTurmas([INFANTIL]), "Infantil 5")
  assert.equal(nomeDasTurmas([PRIMEIRO, SEGUNDO]), "1º ano A e 2º ano B")
  assert.equal(nomeDasTurmas([PRIMEIRO, SEGUNDO, INFANTIL]), "3 turmas")
  assert.equal(todasAsTurmas([PRIMEIRO, SEGUNDO, INFANTIL]), "1º ano A, 2º ano B e Infantil 5")
})
