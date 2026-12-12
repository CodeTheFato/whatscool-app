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

// O template (novo_aviso_escola) avisa que há um aviso novo e mostra só a escola e o título.
// O texto completo fica na plataforma: com texto livre no corpo, a Meta classifica o template
// como marketing, que custa cerca de 10 vezes mais e tem limite de entrega por pessoa.
export async function sendWhatsAppTemplate({ to, schoolName, title }) {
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

  const maxAttempts = 3
  let lastErr

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10_000)

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      })

      const text = await res.text()
      const data = text ? safeJsonParse(text) : null

      if (!res.ok) {
        const errMsg = data?.error?.message || `WhatsApp API error (${res.status})`

        console.error("[WHATSAPP] API error", {
          attempt,
          status: res.status,
          errMsg,
          fbtrace_id: data?.error?.fbtrace_id,
          errorCode: data?.error?.code,
          errorSubcode: data?.error?.error_subcode,
          // Sem requestBody/response aqui: carregam o telefone e o texto da mensagem.
        })

        if (isRetryableStatus(res.status) && attempt < maxAttempts) {
          await sleep(500 * attempt)
          continue
        }

        throw new Error(errMsg)
      }

      console.log("[WHATSAPP] Accepted", {
        attempt,
        messageId: data?.messages?.[0]?.id,
        to: maskPhone(to),
        template,
      })

      return data
    } catch (err) {
      lastErr = err
      const msg =
        err?.name === "AbortError"
          ? "Timeout calling WhatsApp API"
          : (err?.message ?? String(err))

      console.error("[WHATSAPP] Send failed", {
        attempt,
        msg,
        to: maskPhone(to),
        template,
      })

      if (attempt < maxAttempts) {
        await sleep(500 * attempt)
        continue
      }

      throw err
    } finally {
      clearTimeout(timeout)
    }
  }

  throw lastErr ?? new Error("Unknown WhatsApp send error")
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
