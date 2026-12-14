import { NextRequest } from "next/server"
import { ApiError, handleApiError, success, validateBody } from "@/lib/api"
import { prisma } from "@/lib/prisma"
import { chaveConfere, esquema, registrarResultados, reservarEnvios } from "@/lib/whatsapp/entregas"

// Rota da lambda do WhatsApp (lambda/whatsapp-notifier), não de pessoas: sem sessão, com a chave
// WHATSAPP_DELIVERY_SECRET, a mesma configurada na lambda. Detalhes em src/lib/whatsapp/entregas.ts.
export async function POST(request: NextRequest) {
  try {
    const segredo = process.env.WHATSAPP_DELIVERY_SECRET
    if (!segredo) throw new ApiError(503, "Envio pelo WhatsApp sem chave configurada")
    if (!chaveConfere(request.headers.get("authorization"), segredo)) {
      throw new ApiError(401, "Não autorizado")
    }

    let corpo: unknown
    try {
      corpo = await request.json()
    } catch {
      throw new ApiError(400, "Corpo inválido")
    }
    const pedido = validateBody(esquema, corpo)

    const results =
      pedido.action === "claim"
        ? await reservarEnvios(prisma, pedido.items)
        : await registrarResultados(prisma, pedido.items)
    return success({ results })
  } catch (error) {
    return handleApiError(error, "Erro no envio pelo WhatsApp")
  }
}
