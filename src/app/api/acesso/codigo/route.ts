import { NextRequest } from "next/server"
import { handleApiError, success } from "@/lib/api"
import { ipDaRequisicao } from "@/lib/acesso/limite"
import { aparelhoDaRequisicao, gravarAparelho } from "@/lib/acesso/aparelho"
import { AcessoService } from "@/lib/services/acesso.service"

// Responsável pede o código de acesso: { entrada: celular ou e-mail } ou { convite: token do link }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const resultado = await AcessoService.pedirCodigo(
      { entrada: typeof body.entrada === "string" ? body.entrada : undefined, convite: typeof body.convite === "string" ? body.convite : undefined },
      ipDaRequisicao(request.headers),
    )
    return gravarAparelho(success(resultado), aparelhoDaRequisicao(request))
  } catch (error) {
    return handleApiError(error, "Erro ao enviar o código")
  }
}
