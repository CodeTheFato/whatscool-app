// Conversa da lambda com o app (rota /api/internal/whatsapp): reservar o envio antes de chamar a
// Meta e registrar o resultado depois. As regras ficam no app, em src/lib/whatsapp/entregas.ts.
export const APP_TIMEOUT_MS = 8_000

export async function callDeliveryApi(action, items, env = process.env) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), APP_TIMEOUT_MS)

  try {
    const res = await fetch(env.WHATSAPP_DELIVERY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.WHATSAPP_DELIVERY_SECRET}`,
      },
      body: JSON.stringify({ action, items }),
      signal: controller.signal,
    })
    const text = await res.text()

    // Sem o corpo no erro: a resposta de erro pode repetir dados do pedido
    if (!res.ok) throw new Error(`O app respondeu ${res.status} (${action})`)

    let data
    try {
      data = JSON.parse(text)
    } catch {
      throw new Error(`Resposta do app não é JSON (${action})`)
    }
    if (!Array.isArray(data?.results) || data.results.length !== items.length) {
      throw new Error(`Resposta do app sem um resultado por envio (${action})`)
    }
    return data.results
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error(`O app não respondeu em ${APP_TIMEOUT_MS / 1000} s (${action})`)
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/** `[{ claimed }]` na ordem dos itens. `claimed: false` quer dizer "não envie". */
export function claimDeliveries(items, env) {
  return callDeliveryApi("claim", items, env)
}

// Duas tentativas: sem o registro, o envio fica reservado e pendente no banco, e uma mensagem que
// deveria voltar para a fila não seria reenviada (a reserva continua de pé).
export async function reportDeliveries(items, env) {
  try {
    return await callDeliveryApi("report", items, env)
  } catch (err) {
    console.warn("[ENTREGA] Registro do resultado falhou, tentando de novo", { error: err?.message })
    await new Promise((r) => setTimeout(r, 1_000))
    return callDeliveryApi("report", items, env)
  }
}
