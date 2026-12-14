import { ATTEMPT_TIMEOUT_MS, maskPhone, sendWhatsAppTemplate, WhatsAppSendError } from './whatsappNotification.mjs'
import { claimDeliveries, reportDeliveries } from './entregas.mjs'

const KNOWN_TYPES = ["WHATSAPP_ANNOUNCEMENT", "WHATSAPP_ACTIVITY"]

const ACTIVITY_LABELS = {
  HOMEWORK: "Lição de casa",
  EVENT: "Evento",
}

const REQUIRED_ENV = [
  "WHATSAPP_TOKEN",
  "WHATSAPP_PHONE_NUMBER_ID",
  "WHATSAPP_TEMPLATE_MESSAGE",
  "WHATSAPP_DELIVERY_URL",
  "WHATSAPP_DELIVERY_SECRET",
]

// Tempo guardado no fim da execução para registrar os resultados no app (até duas chamadas de
// 8 s) e terminar antes do timeout da lambda. Com o timeout de 60 s, sobram 35 s para a Meta.
export const REPORT_RESERVE_MS = 25_000

const MAX_ERROR_MESSAGE = 500

// Cada mensagem da fila é um responsável. O envio é único: a lambda reserva no app antes de
// chamar a Meta, e uma mensagem que a fila entregar de novo (porque a lambda caiu ou demorou)
// encontra a reserva e não vira um segundo WhatsApp. Só voltam para a fila as mensagens que a
// Meta com certeza não recebeu.
export const handler = async (event, context) => {
  const startedAt = Date.now()
  const remainingMs =
    typeof context?.getRemainingTimeInMillis === "function" ? context.getRemainingTimeInMillis() : 60_000
  const sendDeadline = startedAt + remainingMs - REPORT_RESERVE_MS
  const records = Array.isArray(event?.Records) ? event.Records : []

  console.log("[SQS] Received batch", {
    totalRecords: records.length,
    eventSource: records[0]?.eventSource,
    eventSourceARN: records[0]?.eventSourceARN,
    awsRegion: records[0]?.awsRegion,
  })

  const failures = []
  const fail = (record) => failures.push({ itemIdentifier: record?.messageId || "unknown-message-id" })
  const done = () => ({ batchItemFailures: failures })

  const missing = REQUIRED_ENV.filter((name) => !process.env[name])
  if (missing.length > 0) {
    console.error("[SQS] Configuração incompleta: nada foi enviado e o lote volta para a fila", { missing })
    records.forEach(fail)
    return done()
  }

  if (Date.now() + ATTEMPT_TIMEOUT_MS > sendDeadline) {
    console.error("[SQS] Timeout da lambda curto demais para enviar (use 60 s): o lote volta para a fila", {
      remainingMs,
    })
    records.forEach(fail)
    return done()
  }

  const jobs = []
  let invalid = 0
  for (const record of records) {
    try {
      const job = parseRecord(record)
      if (job) jobs.push(job)
    } catch (err) {
      console.error("[SQS] Failed to process message", { messageId: record?.messageId, error: errorText(err) })
      invalid++
      fail(record)
    }
  }

  if (jobs.length === 0) return done()

  let claims
  try {
    claims = await claimDeliveries(jobs.map((job) => job.key))
  } catch (err) {
    console.error("[ENTREGA] Reserva falhou: nada foi enviado e o lote volta para a fila", { error: errorText(err) })
    jobs.forEach((job) => fail(job.record))
    return done()
  }

  const claimed = jobs.filter((_, i) => claims[i]?.claimed === true)
  const skipped = jobs.filter((_, i) => claims[i]?.claimed !== true)
  if (skipped.length > 0) {
    console.log("[ENTREGA] Já reservado ou encerrado, não enviado de novo", {
      items: skipped.map((job) => ({ entityId: job.key.entityId, recipientUserId: job.key.recipientUserId })),
    })
  }

  const outcomes = await Promise.all(claimed.map((job) => sendJob(job, sendDeadline)))
  claimed.forEach((job, i) => {
    if (outcomes[i].outcome === "retry") fail(job.record)
  })

  if (claimed.length > 0) {
    const reports = claimed.map((job, i) => ({ ...job.key, ...outcomes[i] }))
    try {
      await reportDeliveries(reports)
    } catch (err) {
      // O que foi enviado está nos logs ([WHATSAPP] Accepted, com o messageId)
      console.error("[ENTREGA] Resultado não registrado no app", {
        error: errorText(err),
        results: reports.map(({ entityId, recipientUserId, outcome, providerMessageId }) => ({
          entityId,
          recipientUserId,
          outcome,
          providerMessageId,
        })),
      })
    }
  }

  const count = (outcome) => outcomes.filter((o) => o.outcome === outcome).length
  console.log("[SQS] Batch processed", {
    sent: count("sent"),
    failed: count("failed"),
    retry: count("retry"),
    unconfirmed: count("unconfirmed"),
    skipped: skipped.length,
    invalid,
    batchItemFailures: failures.length,
  })

  return done()
}

// Lê a mensagem da fila. Devolve null quando não há nada a enviar; lança erro se a mensagem é inválida
// (ela volta para a fila e, depois das entregas, vai para a DLQ).
function parseRecord(record) {
  const rawBody = record?.body

  if (!rawBody || typeof rawBody !== "string") {
    throw new Error("Missing or invalid record.body")
  }

  let payload
  try {
    payload = JSON.parse(rawBody)
  } catch {
    throw new Error("Invalid JSON in record.body")
  }

  const {
    type,
    announcementId,
    recipientUserId,
    content,
    notifyViaWhatsapp,
    recipientPhone,
    schoolName,
    category,
    title,
  } = payload ?? {}

  // announcementId é o id do comunicado ou da atividade
  const entityId = announcementId

  // Validações mínimas
  if (!type || typeof type !== "string") throw new Error("payload.type is required")
  if (!entityId || typeof entityId !== "string") throw new Error("payload.announcementId is required")
  if (!recipientUserId || typeof recipientUserId !== "string") throw new Error("payload.recipientUserId is required")
  if (!content || typeof content !== "string" || !content.trim()) throw new Error("payload.content is required")

  // Se notifyViaWhatsapp for false, ignora
  if (!notifyViaWhatsapp) {
    console.log("[SQS] notifyViaWhatsapp=false -> skipping", { entityId, recipientUserId })
    return null
  }

  if (!KNOWN_TYPES.includes(type)) {
    throw new Error(`Unknown payload.type: ${type}`)
  }

  // O WhatsApp leva só o título. O texto completo (content) fica na plataforma.
  const templateTitle = type === "WHATSAPP_ACTIVITY"
    ? buildActivityTitle({ category, title })
    : (typeof title === "string" && title.trim()) || "Novo comunicado"

  return {
    record,
    key: { type, entityId, recipientUserId },
    to: resolveRecipientPhone(recipientPhone, process.env),
    schoolName: schoolName || "Escola",
    title: templateTitle,
  }
}

// Envia um WhatsApp já reservado e diz o que registrar: sent, failed, retry ou unconfirmed.
async function sendJob(job, deadline) {
  const { entityId, recipientUserId, type } = job.key

  if (!job.to) {
    // Responsável sem telefone recebe só na plataforma. Não volta para a fila.
    console.warn("[SQS] Responsável sem telefone, WhatsApp não enviado", { entityId, recipientUserId })
    return { outcome: "failed", errorCode: "NO_PHONE", errorMessage: "Responsável sem telefone" }
  }

  console.log("[SQS] Processing", { type, entityId, recipientUserId, to: maskPhone(job.to), schoolName: job.schoolName })

  try {
    const { messageId } = await sendWhatsAppTemplate({
      to: job.to,
      schoolName: job.schoolName,
      title: job.title,
      deadline,
    })
    return { outcome: "sent", providerMessageId: messageId }
  } catch (err) {
    if (err instanceof WhatsAppSendError) {
      return { outcome: err.kind, errorCode: err.code, errorMessage: truncate(err.message) }
    }
    // Erro antes de chamar a Meta (configuração, por exemplo): pode tentar de novo
    console.error("[SQS] Unexpected send error", { entityId, recipientUserId, error: errorText(err) })
    return { outcome: "retry", errorCode: "UNEXPECTED", errorMessage: truncate(errorText(err)) }
  }
}

const errorText = (err) => (err instanceof Error ? err.message : String(err))
const truncate = (text) => (text.length > MAX_ERROR_MESSAGE ? `${text.slice(0, MAX_ERROR_MESSAGE - 1)}…` : text)

// O número de teste (WHATSAPP_TEST_TO) só substitui um telefone ausente quando
// WHATSAPP_ALLOW_TEST_FALLBACK=true, o que nunca deve estar ligado em produção:
// sem isso, comunicados de famílias sem telefone iriam para o número de teste (item 4 do QA).
export function resolveRecipientPhone(recipientPhone, env) {
  if (typeof recipientPhone === "string" && recipientPhone.trim()) return recipientPhone.trim()
  if (env.WHATSAPP_ALLOW_TEST_FALLBACK === "true" && env.WHATSAPP_TEST_TO) return env.WHATSAPP_TEST_TO
  return null
}

function buildActivityTitle({ category, title }) {
  const label = ACTIVITY_LABELS[category] || "Atividade"
  return `${label}: ${(typeof title === "string" && title.trim()) || "nova atividade"}`
}
