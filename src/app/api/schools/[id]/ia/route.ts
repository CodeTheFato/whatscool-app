import { NextRequest } from "next/server"
import { z } from "zod"
import { ApiError, handleApiError, requireRole, success, validateBody } from "@/lib/api"
import { getCotaDaEscola } from "@/lib/queries/uso-ia"
import { AiUsageService } from "@/lib/services/ai-usage.service"

// IA de uma escola: só o admin da plataforma liga, desliga e muda a cota mensal (em usos).

const esquema = z
  .object({
    ativa: z.boolean().optional(),
    limiteMensal: z.number().int().min(0).max(1_000_000).optional(),
  })
  .refine((dados) => dados.ativa !== undefined || dados.limiteMensal !== undefined, {
    message: "Informe a IA ligada ou desligada, ou a cota mensal.",
  })

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["ADMIN"])
    const { id } = await params
    const cota = await getCotaDaEscola(id)
    if (!cota) throw new ApiError(404, "Escola não encontrada")
    return success(cota)
  } catch (error) {
    return handleApiError(error, "Erro ao consultar a IA da escola")
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(["ADMIN"])
    const { id } = await params
    const mudancas = validateBody(esquema, await request.json())
    await AiUsageService.configurar(id, mudancas)
    return success(await getCotaDaEscola(id))
  } catch (error) {
    return handleApiError(error, "Erro ao salvar a IA da escola")
  }
}
