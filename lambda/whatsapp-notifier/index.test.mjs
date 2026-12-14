// Testes da lambda do WhatsApp (node --test). As chamadas à Meta e ao app são simuladas.
import { test, beforeEach, afterEach } from "node:test"
import assert from "node:assert/strict"
import { handler, resolveRecipientPhone } from "./index.mjs"
import { maskPhone, toTemplateParam, MAX_TITLE } from "./whatsappNotification.mjs"

const APP = "https://app.teste/api/internal/whatsapp"
const SEGREDO = "s".repeat(64)

const VARIAVEIS = [
  "WHATSAPP_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_TEMPLATE_MESSAGE",
  "WHATSAPP_TEST_TO",
  "WHATSAPP_ALLOW_TEST_FALLBACK",
  "WHATSAPP_TEMPLATE_LANGUAGE",
  "WHATSAPP_DELIVERY_URL",
  "WHATSAPP_DELIVERY_SECRET",
]
const ambienteOriginal = Object.fromEntries(VARIAVEIS.map((nome) => [nome, process.env[nome]]))
const fetchOriginal = globalThis.fetch

// O que a Meta e o app simulados receberam e como respondem
let enviados
let chamadasDaMeta
let reservados
let registros
let pedidosAoApp
let respostaDaMeta
let appFora

const chaveDoEnvio = (item) => `${item.type}:${item.entityId}:${item.recipientUserId}`
const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status })

beforeEach(() => {
  enviados = []
  chamadasDaMeta = 0
  reservados = new Set()
  registros = []
  pedidosAoApp = []
  appFora = false
  respostaDaMeta = () => json({ messages: [{ id: "wamid.teste" }] })
  process.env.WHATSAPP_TOKEN = "token-de-teste"
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123"
  process.env.WHATSAPP_TEMPLATE_MESSAGE = "aviso_escola"
  process.env.WHATSAPP_DELIVERY_URL = APP
  process.env.WHATSAPP_DELIVERY_SECRET = SEGREDO
  delete process.env.WHATSAPP_TEST_TO
  delete process.env.WHATSAPP_ALLOW_TEST_FALLBACK
  delete process.env.WHATSAPP_TEMPLATE_LANGUAGE
  globalThis.fetch = async (url, init) => {
    if (url === APP) {
      const pedido = JSON.parse(init.body)
      pedidosAoApp.push({ ...pedido, authorization: init.headers.Authorization })
      if (appFora) return json({ error: "fora do ar" }, 503)
      if (pedido.action === "claim") {
        return json({
          results: pedido.items.map((item) => {
            const chave = chaveDoEnvio(item)
            if (reservados.has(chave)) return { claimed: false }
            reservados.add(chave)
            return { claimed: true }
          }),
        })
      }
      registros.push(...pedido.items)
      for (const item of pedido.items) if (item.outcome === "retry") reservados.delete(chaveDoEnvio(item))
      return json({ results: pedido.items.map(() => ({ updated: true })) })
    }
    chamadasDaMeta++
    enviados.push(JSON.parse(init.body))
    return respostaDaMeta(chamadasDaMeta)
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
    title: "Reunião de pais",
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
  assert.equal(registros[0].outcome, "failed")
  assert.equal(registros[0].errorCode, "NO_PHONE")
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

const parametro = (enviado, nome) =>
  enviado.template.components[0].parameters.find((p) => p.parameter_name === nome).text

test("item 14: envia o template em português (pt_BR) por padrão", async () => {
  await handler(eventoSqs({ recipientPhone: "5511999990000" }))
  assert.equal(enviados[0].template.name, "aviso_escola")
  assert.equal(enviados[0].template.language.code, "pt_BR")
})

test("WHATSAPP_TEMPLATE_LANGUAGE troca o idioma do template", async () => {
  process.env.WHATSAPP_TEMPLATE_LANGUAGE = "en_US"
  await handler(eventoSqs({ recipientPhone: "5511999990000" }))
  assert.equal(enviados[0].template.language.code, "en_US")
})

test("o WhatsApp leva a escola e o título; o texto completo fica na plataforma", async () => {
  await handler(eventoSqs({ recipientPhone: "5511999990000" }))
  assert.equal(parametro(enviados[0], "school_name"), "Escola Teste")
  assert.equal(parametro(enviados[0], "title"), "Reunião de pais")
  assert.doesNotMatch(JSON.stringify(enviados[0]), /sexta às 18h/)
})

test("comunicado sem título usa \"Novo comunicado\"", async () => {
  await handler(eventoSqs({ recipientPhone: "5511999990000", title: "  " }))
  assert.equal(parametro(enviados[0], "title"), "Novo comunicado")
})

test("título com quebra de linha vira uma linha só, aceita pela Meta", async () => {
  await handler(eventoSqs({ recipientPhone: "5511999990000", title: "Reunião\r\n\tde   pais" }))
  const texto = parametro(enviados[0], "title")
  assert.equal(texto, "Reunião · de pais")
  assert.doesNotMatch(texto, /[\n\r\t]| {5,}/)
})

test("título longo é cortado com reticências", async () => {
  await handler(eventoSqs({ recipientPhone: "5511999990000", title: "a ".repeat(200) }))
  const texto = parametro(enviados[0], "title")
  assert.ok(texto.length <= MAX_TITLE)
  assert.ok(texto.endsWith("…"))
})

test("lição de casa chega com o rótulo em português", async () => {
  await handler(eventoSqs({
    type: "WHATSAPP_ACTIVITY",
    recipientPhone: "5511999990000",
    category: "HOMEWORK",
    title: "Frações",
    content: "Exercícios 1 a 5 da página 32",
  }))
  assert.equal(parametro(enviados[0], "title"), "Lição de casa: Frações")
})

test("toTemplateParam lida com texto vazio e nome curto", () => {
  assert.equal(toTemplateParam(null, 60), "")
  assert.equal(toTemplateParam("  Escola\tTeste  ", 60), "Escola Teste")
})

// ==================== Envio único (reserva no app) ====================

const comTelefone = (extra = {}) => eventoSqs({ recipientPhone: "5511999990000", ...extra })
const erroDaMeta = (status, code, message = "erro da Meta") => () => json({ error: { code, message } }, status)

test("reserva no app antes de enviar e registra o envio com o id da Meta", async () => {
  const resultado = await handler(comTelefone())
  assert.deepEqual(resultado.batchItemFailures, [])
  assert.deepEqual(
    pedidosAoApp.map((p) => p.action),
    ["claim", "report"],
  )
  assert.equal(pedidosAoApp[0].authorization, `Bearer ${SEGREDO}`)
  assert.deepEqual(pedidosAoApp[0].items, [
    { type: "WHATSAPP_ANNOUNCEMENT", entityId: "comunicado-1", recipientUserId: "responsavel-1" },
  ])
  assert.equal(registros[0].outcome, "sent")
  assert.equal(registros[0].providerMessageId, "wamid.teste")
})

test("a fila entrega a mesma mensagem duas vezes: o pai recebe um WhatsApp só", async () => {
  const primeira = await handler(comTelefone())
  const segunda = await handler(comTelefone())
  assert.deepEqual(primeira.batchItemFailures, [])
  assert.deepEqual(segunda.batchItemFailures, [], "a repetida sai da fila sem enviar")
  assert.equal(enviados.length, 1)
})

test("app fora do ar: nada é enviado e a mensagem volta para a fila", async () => {
  appFora = true
  const resultado = await handler(comTelefone())
  assert.equal(enviados.length, 0)
  assert.deepEqual(resultado.batchItemFailures, [{ itemIdentifier: "mensagem-1" }])
})

test("sem a configuração do app, nada é enviado e o lote volta para a fila", async () => {
  delete process.env.WHATSAPP_DELIVERY_SECRET
  const resultado = await handler(comTelefone())
  assert.equal(enviados.length, 0)
  assert.equal(pedidosAoApp.length, 0)
  assert.deepEqual(resultado.batchItemFailures, [{ itemIdentifier: "mensagem-1" }])
})

test("timeout da lambda curto (3 s): não reserva nem envia, e o lote volta para a fila", async () => {
  const resultado = await handler(comTelefone(), { getRemainingTimeInMillis: () => 3_000 })
  assert.equal(pedidosAoApp.length, 0)
  assert.equal(enviados.length, 0)
  assert.deepEqual(resultado.batchItemFailures, [{ itemIdentifier: "mensagem-1" }])
})

test("a Meta não responde a tempo: não tenta de novo, nem pela fila (pode ter chegado)", async () => {
  respostaDaMeta = () => {
    throw Object.assign(new Error("This operation was aborted"), { name: "AbortError" })
  }
  const resultado = await handler(comTelefone())
  assert.equal(chamadasDaMeta, 1)
  assert.deepEqual(resultado.batchItemFailures, [])
  assert.equal(registros[0].outcome, "unconfirmed")
  assert.equal(registros[0].errorCode, "TIMEOUT")
  await handler(comTelefone())
  assert.equal(chamadasDaMeta, 1, "a mensagem repetida encontra a reserva")
})

test("conexão caiu no meio: não confirmado, sem nova tentativa", async () => {
  respostaDaMeta = () => {
    throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } })
  }
  const resultado = await handler(comTelefone())
  assert.equal(chamadasDaMeta, 1)
  assert.deepEqual(resultado.batchItemFailures, [])
  assert.equal(registros[0].outcome, "unconfirmed")
})

test("sem conexão antes de enviar: tenta de novo na hora e envia", async () => {
  respostaDaMeta = (n) => {
    if (n === 1) throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } })
    return json({ messages: [{ id: "wamid.2" }] })
  }
  const resultado = await handler(comTelefone())
  assert.equal(chamadasDaMeta, 2)
  assert.deepEqual(resultado.batchItemFailures, [])
  assert.equal(registros[0].providerMessageId, "wamid.2")
})

test("Meta fora do ar (503): 3 tentativas, desfaz a reserva e devolve para a fila", async () => {
  respostaDaMeta = erroDaMeta(503, 131000)
  const resultado = await handler(comTelefone())
  assert.equal(chamadasDaMeta, 3)
  assert.deepEqual(resultado.batchItemFailures, [{ itemIdentifier: "mensagem-1" }])
  assert.equal(registros[0].outcome, "retry")
  respostaDaMeta = () => json({ messages: [{ id: "wamid.3" }] })
  const depois = await handler(comTelefone())
  assert.deepEqual(depois.batchItemFailures, [], "a próxima entrega da fila consegue reservar e enviar")
  assert.equal(registros[1].providerMessageId, "wamid.3")
})

test("erro definitivo da Meta (número inválido): falhou, sem repetir", async () => {
  respostaDaMeta = erroDaMeta(400, 131026, "Message undeliverable")
  const resultado = await handler(comTelefone())
  assert.equal(chamadasDaMeta, 1)
  assert.deepEqual(resultado.batchItemFailures, [])
  assert.deepEqual(
    { outcome: registros[0].outcome, errorCode: registros[0].errorCode, errorMessage: registros[0].errorMessage },
    { outcome: "failed", errorCode: "131026", errorMessage: "Message undeliverable" },
  )
})

test("token vencido: não repete na hora, volta para a fila (e depois para a DLQ)", async () => {
  respostaDaMeta = erroDaMeta(401, 190, "Error validating access token")
  const resultado = await handler(comTelefone())
  assert.equal(chamadasDaMeta, 1)
  assert.deepEqual(resultado.batchItemFailures, [{ itemIdentifier: "mensagem-1" }])
  assert.equal(registros[0].outcome, "retry")
})

test("lote com repetida, nova e inválida: só a nova é enviada, só a inválida volta", async () => {
  await handler(comTelefone())
  const corpo = (usuario) =>
    JSON.stringify({
      type: "WHATSAPP_ACTIVITY",
      announcementId: "atividade-1",
      recipientUserId: usuario,
      recipientPhone: "5511988880000",
      category: "EVENT",
      title: "Festa junina",
      content: "Sábado às 10h",
      notifyViaWhatsapp: true,
      schoolName: "Escola Teste",
    })
  const lote = {
    Records: [
      comTelefone().Records[0],
      { messageId: "mensagem-2", body: corpo("responsavel-2") },
      { messageId: "mensagem-3", body: "{não é json" },
    ],
  }
  const resultado = await handler(lote)
  assert.equal(enviados.length, 2, "a primeira chamada mais a nova deste lote")
  assert.equal(parametro(enviados[1], "title"), "Evento: Festa junina")
  assert.deepEqual(resultado.batchItemFailures, [{ itemIdentifier: "mensagem-3" }])
})

test("resultado não registrado no app: o enviado não volta para a fila", async () => {
  let registrosRecusados = 0
  const fetchDoTeste = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    if (url === APP && JSON.parse(init.body).action === "report") {
      registrosRecusados++
      return json({ error: "fora" }, 500)
    }
    return fetchDoTeste(url, init)
  }
  const resultado = await handler(comTelefone())
  assert.equal(enviados.length, 1)
  assert.equal(registrosRecusados, 2, "tenta registrar duas vezes")
  assert.deepEqual(resultado.batchItemFailures, [])
})
