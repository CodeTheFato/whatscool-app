// Telefone no log só com os 4 últimos dígitos.
export function maskPhone(phone) {
  const digits = String(phone ?? "").replace(/\D/g, "")
  return digits.length <= 4 ? "****" : `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`
}

// Limites dos parâmetros do template, para o aviso caber numa notificação curta.
export const MAX_SCHOOL_NAME = 60
export const MAX_TITLE = 120

// A Meta recusa parâmetro de template com quebra de linha, tabulação ou mais de 4 espaços
// seguidos. Cada linha do texto vira um trecho separado por " · ", numa linha só.
export function toTemplateParam(text, maxLength) {
  const texto = String(text ?? "")
    .split(/\r\n|\r|\n/)
    .map((linha) => linha.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" · ")
  if (texto.length <= maxLength) return texto
  return `${texto.slice(0, maxLength - 1).trimEnd()}…`
}

// Envio que não deu certo. `kind` diz o que fazer com a mensagem da fila:
//   retry       a Meta não recebeu: a reserva é desfeita e a fila tenta de novo mais tarde
//   failed      erro definitivo (número inválido, template recusado): repetir não adianta
//   unconfirmed não dá para saber se a Meta recebeu (tempo esgotado, conexão caiu no meio):
//               não se tenta de novo, para o pai não receber duas mensagens
export class WhatsAppSendError extends Error {
  constructor(kind, code, message) {
    super(message)
    this.name = "WhatsAppSendError"
    this.kind = kind
    this.code = code
  }
}

export const ATTEMPT_TIMEOUT_MS = 10_000
const MAX_ATTEMPTS = 3

// Erros da Meta que passam com o tempo: limites de envio e token vencido. Voltam para a fila em vez
// de tentar de novo na hora; se esgotarem as entregas, ficam na DLQ para reenviar depois da correção.
const LATER_CODES = new Set([4, 80007, 130429, 131048, 131056, 190])
// Falhas antes de a requisição sair: a Meta não recebeu nada e dá para tentar de novo.
const CONNECT_ERRORS = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"])

// O template (novo_aviso_escola) avisa que há um aviso novo e mostra só a escola e o título.
// O texto completo fica na plataforma: com texto livre no corpo, a Meta classifica o template
// como marketing, que custa cerca de 10 vezes mais e tem limite de entrega por pessoa.
// `deadline` (em ms, como Date.now()) é até quando uma tentativa pode terminar nesta execução.
export async function sendWhatsAppTemplate({ to, schoolName, title, deadline = Infinity }) {
  const token = assertEnv("WHATSAPP_TOKEN")
  const phoneNumberId = assertEnv("WHATSAPP_PHONE_NUMBER_ID")
  const template = assertEnv("WHATSAPP_TEMPLATE_MESSAGE")
  // O template precisa existir na Meta neste idioma (novo_aviso_escola é em português).
  const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE || "pt_BR"
  const version = process.env.WHATSAPP_GRAPH_VERSION ?? "v25.0"

  const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`

  const body = {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: template,
      language: { code: language },
      components: [
        {
          type: "body",
          parameters: [
            {
              type: "text",
              parameter_name: "school_name",
              text: toTemplateParam(schoolName, MAX_SCHOOL_NAME),
            },
            {
              type: "text",
              parameter_name: "title",
              text: toTemplateParam(title, MAX_TITLE),
            },
          ],
        },
      ],
    },
  }

  let lastError = null

  for (let attempt = 1; ; attempt++) {
    if (Date.now() + ATTEMPT_TIMEOUT_MS > deadline) {
      throw lastError ?? new WhatsAppSendError("retry", "NO_TIME", "Sem tempo nesta execução para chamar a Meta")
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS)
    let res
    let text = ""

    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
      try {
        text = await res.text()
      } catch {
        // A resposta chegou mas o corpo não: o status já diz se a Meta aceitou
      }
    } catch (err) {
      const connectCode = connectErrorCode(err)
      const msg = err?.message ?? String(err)
      console.error("[WHATSAPP] Send failed", { attempt, msg, connectCode, to: maskPhone(to), template })

      if (connectCode) {
        lastError = new WhatsAppSendError("retry", connectCode, "Sem conexão com a Meta")
        if (attempt < MAX_ATTEMPTS) {
          await sleep(500 * attempt)
          continue
        }
        throw lastError
      }

      // A requisição pode ter chegado à Meta: repetir poderia mandar a mensagem duas vezes
      if (err?.name === "AbortError") {
        throw new WhatsAppSendError("unconfirmed", "TIMEOUT", `A Meta não respondeu em ${ATTEMPT_TIMEOUT_MS / 1000} s`)
      }
      throw new WhatsAppSendError("unconfirmed", "NETWORK", `A conexão com a Meta caiu: ${msg}`)
    } finally {
      clearTimeout(timer)
    }

    const data = text ? safeJsonParse(text) : null

    if (res.ok) {
      const messageId = data?.messages?.[0]?.id ?? null
      console.log("[WHATSAPP] Accepted", { attempt, messageId, to: maskPhone(to), template })
      return { messageId }
    }

    const metaCode = data?.error?.code
    const errMsg = data?.error?.message || `WhatsApp API error (${res.status})`
    const code = String(metaCode ?? res.status)

    console.error("[WHATSAPP] API error", {
      attempt,
      status: res.status,
      errMsg,
      fbtrace_id: data?.error?.fbtrace_id,
      errorCode: metaCode,
      errorSubcode: data?.error?.error_subcode,
      // Sem requestBody/response aqui: carregam o telefone e o texto da mensagem.
    })

    // 429 e 5xx: a Meta não processou a mensagem. Tenta de novo na hora, depois pela fila.
    if (isRetryableStatus(res.status)) {
      lastError = new WhatsAppSendError("retry", code, errMsg)
      if (attempt < MAX_ATTEMPTS) {
        await sleep(500 * attempt)
        continue
      }
      throw lastError
    }

    if (res.status === 401 || LATER_CODES.has(metaCode)) {
      throw new WhatsAppSendError("retry", code, errMsg)
    }

    throw new WhatsAppSendError("failed", code, errMsg)
  }
}

function connectErrorCode(err) {
  const code = err?.cause?.code ?? err?.code
  return CONNECT_ERRORS.has(code) ? code : null
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const assertEnv = (name) => {
  const v = process.env[name]
  if (!v) throw new Error(`Missing env var: ${name}`)
  return v
}

const safeJsonParse = (text) => {
  try { return JSON.parse(text) } catch { return { raw: text } }
}

const isRetryableStatus = (status) => status === 429 || (status >= 500 && status <= 599)
