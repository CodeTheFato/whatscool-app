import { NextRequest } from "next/server"
import { handleApiError, requireRole, success } from "@/lib/api"
import { CelularService } from "@/lib/services/celular.service"

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(["PARENT"])
    const body = await request.json().catch(() => ({}))
    return success(await CelularService.confirmarTroca(user, { pedidoId: String(body.pedidoId ?? ""), codigo: String(body.codigo ?? "") }))
  } catch (error) {
    return handleApiError(error, "Erro ao trocar o celular")
  }
}
