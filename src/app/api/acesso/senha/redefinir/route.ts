import { NextRequest } from "next/server"
import { handleApiError, success } from "@/lib/api"
import { SenhaService } from "@/lib/services/senha.service"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    return success(await SenhaService.redefinir({ token: String(body.token ?? ""), senha: String(body.senha ?? "") }))
  } catch (error) {
    return handleApiError(error, "Erro ao criar a senha nova")
  }
}
