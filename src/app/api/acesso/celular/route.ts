import { NextRequest } from "next/server"
import { handleApiError, requireRole, success } from "@/lib/api"
import { ipDaRequisicao } from "@/lib/acesso/limite"
import { CelularService } from "@/lib/services/celular.service"

// Responsável logado pede um código para o celular novo
export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(["PARENT"])
    const body = await request.json().catch(() => ({}))
    return success(await CelularService.pedirTroca(user, String(body.celular ?? ""), ipDaRequisicao(request.headers)))
  } catch (error) {
    return handleApiError(error, "Erro ao enviar o código para o celular novo")
  }
}
