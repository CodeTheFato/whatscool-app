import { NextRequest } from "next/server"
import { handleApiError, success } from "@/lib/api"
import { ipDaRequisicao } from "@/lib/acesso/limite"
import { SenhaService } from "@/lib/services/senha.service"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    return success(await SenhaService.pedirNovaSenha(String(body.email ?? ""), ipDaRequisicao(request.headers)))
  } catch (error) {
    return handleApiError(error, "Erro ao pedir uma senha nova")
  }
}
