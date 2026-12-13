import { NextRequest } from "next/server"
import { z } from "zod"
import { ApiError, handleApiError, requireRole, success, validateBody } from "@/lib/api"
import { AIService } from "@/lib/services/ai.service"
import { AiUsageService } from "@/lib/services/ai-usage.service"
import { AssistantService, LIMITES } from "@/lib/services/assistant.service"

// Uma pergunta pode levar algumas chamadas à IA (uma por ida às ferramentas)
export const maxDuration = 60

// Primeira fase: só a equipe da escola. Pais e alunos ficam para depois.
const PAPEIS = ["ADMIN", "SECRETARY", "TEACHER"]

const esquema = z.object({
  mensagens: z
    .array(
      z.object({
        papel: z.enum(["usuario", "assistente"]),
        // As respostas do assistente voltam no histórico e podem passar do limite da pergunta
        texto: z.string().trim().min(1).max(8000),
      }),
    )
    .min(1)
    .max(60),
})

/** Se o assistente está disponível neste ambiente: a tela avisa antes de a pessoa digitar. */
export async function GET() {
  try {
    const user = await requireRole(PAPEIS)
    return success({
      disponivel: AIService.disponivel(),
      limiteDeCaracteres: LIMITES.caracteresPorMensagem,
      cota: await AiUsageService.cota(user, "ASSISTANT"),
    })
  } catch (error) {
    return handleApiError(error, "Erro ao consultar o assistente")
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(PAPEIS)
    const { mensagens } = validateBody(esquema, await request.json())
    const ultima = mensagens[mensagens.length - 1]
    if (ultima.papel === "usuario" && ultima.texto.length > LIMITES.caracteresPorMensagem) {
      throw new ApiError(400, `A pergunta pode ter até ${LIMITES.caracteresPorMensagem} caracteres.`)
    }
    const { resposta } = await AssistantService.responder(user, mensagens)
    // A cota atualizada volta junto: o painel avisa quando faltar pouco
    return success({ resposta, cota: await AiUsageService.cota(user, "ASSISTANT") })
  } catch (error) {
    return handleApiError(error, "Erro ao falar com o assistente")
  }
}
