// Testes da lambda do WhatsApp (node --test). A chamada à API da Meta é simulada.
import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"
import { handler, resolveRecipientPhone } from "./index.mjs"
import { maskPhone } from "./whatsappNotification.mjs"

const VARIAVEIS = [
  "WHATSAPP_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_TEMPLATE_MESSAGE",
  "WHATSAPP_TEST_TO",
  "WHATSAPP_ALLOW_TEST_FALLBACK",
]
const ambienteOriginal = Object.fromEntries(VARIAVEIS.map((nome) => [nome, process.env[nome]]))
const fetchOriginal = globalThis.fetch
let enviados

beforeEach(() => {
  enviados = []
  process.env.WHATSAPP_TOKEN = "token-de-teste"
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123"
  process.env.WHATSAPP_TEMPLATE_MESSAGE = "aviso_escola"
  delete process.env.WHATSAPP_TEST_TO
  delete process.env.WHATSAPP_ALLOW_TEST_FALLBACK
  globalThis.fetch = async (_url, init) => {
    enviados.push(JSON.parse(init.body))
    return new Response(JSON.stringify({ messages: [{ id: "wamid.teste" }] }), { status: 200 })
  }
})

afterEach(() => {
  globalThis.fetch = fetchOriginal
  for (const [nome, valor] of Object.entries(ambienteOriginal)) {
    if (valor === undefined) delete process.env[nome]
    else process.env[nome] = valor
  }
})

function eventoSqs(payload) {
  const corpo = {
    type: "WHATSAPP_ANNOUNCEMENT",
    announcementId: "comunicado-1",
    recipientUserId: "responsavel-1",
    content: "Reunião de pais na sexta às 18h.",
    notifyViaWhatsapp: true,
    schoolName: "Escola Teste",
    ...payload,
  }
  return { Records: [{ messageId: "mensagem-1", body: JSON.stringify(corpo) }] }
}

test("envia para o telefone do responsável", async () => {
  const resultado = await handler(eventoSqs({ recipientPhone: "5511999990000" }))
  assert.deepEqual(resultado.batchItemFailures, [])
  assert.equal(enviados.length, 1)
  assert.equal(enviados[0].to, "5511999990000")
})

test("item 4: responsável sem telefone não recebe, nem pelo número de teste", async () => {
  process.env.WHATSAPP_TEST_TO = "5511000000000"
  const resultado = await handler(eventoSqs({ recipientPhone: null }))
  assert.deepEqual(resultado.batchItemFailures, [], "não é falha: a mensagem não volta para a fila")
  assert.equal(enviados.length, 0)
})

test("o número de teste só entra com WHATSAPP_ALLOW_TEST_FALLBACK=true", async () => {
  process.env.WHATSAPP_TEST_TO = "5511000000000"
  process.env.WHATSAPP_ALLOW_TEST_FALLBACK = "true"
  await handler(eventoSqs({ recipientPhone: null }))
  assert.equal(enviados.length, 1)
  assert.equal(enviados[0].to, "5511000000000")
})

test("resolveRecipientPhone ignora telefone vazio e fallback desligado", () => {
  assert.equal(resolveRecipientPhone("  ", {}), null)
  assert.equal(resolveRecipientPhone(undefined, { WHATSAPP_TEST_TO: "5511000000000" }), null)
  assert.equal(resolveRecipientPhone(" 5511999990000 ", {}), "5511999990000")
})

test("maskPhone mostra só os 4 últimos dígitos", () => {
  assert.equal(maskPhone("+55 11 99999-0000"), "*********0000")
  assert.equal(maskPhone("123"), "****")
  assert.equal(maskPhone(null), "****")
})
