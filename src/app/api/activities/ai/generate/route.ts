import { NextRequest } from "next/server"
import { requireRole, handleApiError, success, validateBody } from "@/lib/api"
import { AIService } from "@/lib/services/ai.service"
import { AiUsageService } from "@/lib/services/ai-usage.service"
import { aiGenerateSchema } from "@/lib/validations/activity"

// Se a IA está configurada neste servidor: o painel avisa antes de a professora digitar o tema
export async function GET() {
  try {
    const user = await requireRole(["ADMIN", "SECRETARY", "TEACHER"])
    // A cota avisa antes de a professora digitar: IA desligada, cota do mês no fim ou limite do dia
    return success({ disponivel: AIService.disponivel(), cota: await AiUsageService.cota(user, "LESSON") })
  } catch (error) {
    return handleApiError(error, "Erro ao verificar a IA")
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(["ADMIN", "SECRETARY", "TEACHER"])
    const body = await request.json()
    const data = validateBody(aiGenerateSchema, body)
    const result = await AIService.generateHomework(user, data)
    return success(result)
  } catch (error) {
    return handleApiError(error, "Erro ao gerar conteúdo com IA")
  }
}
