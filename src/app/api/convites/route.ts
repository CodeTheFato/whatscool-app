import { NextRequest } from "next/server"
import { handleApiError, requireRole, success } from "@/lib/api"
import { ImplantacaoService } from "@/lib/services/implantacao.service"

// Envio da escola toda: centenas de mensagens, 5 por vez
export const maxDuration = 300

// Painel "Quem já entrou" da secretaria
export async function GET() {
  try {
    const user = await requireRole(["SECRETARY"])
    return success(await ImplantacaoService.painel(user.schoolId))
  } catch (error) {
    return handleApiError(error, "Erro ao carregar os convites")
  }
}

// Envia os convites pendentes: da escola toda (encerra a implantação) ou de uma turma
export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(["SECRETARY"])
    const body = await request.json().catch(() => ({}))
    const classId = typeof body.classId === "string" && body.classId ? body.classId : null
    return success(await ImplantacaoService.enviarPendentes(user.schoolId, user.id, { classId }))
  } catch (error) {
    return handleApiError(error, "Erro ao enviar os convites")
  }
}
