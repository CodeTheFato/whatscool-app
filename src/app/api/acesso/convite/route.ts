import { NextRequest } from "next/server"
import { handleApiError, success } from "@/lib/api"
import { ConviteService } from "@/lib/services/convite.service"

// Equipe aceita o convite: cria a senha e aceita os termos
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const resultado = await ConviteService.aceitarEquipe({
      token: String(body.token ?? ""),
      senha: String(body.senha ?? ""),
      aceitouTermos: body.aceitouTermos === true,
    })
    return success(resultado)
  } catch (error) {
    return handleApiError(error, "Erro ao aceitar o convite")
  }
}
