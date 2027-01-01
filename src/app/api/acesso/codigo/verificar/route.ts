import { NextRequest } from "next/server"
import { handleApiError, success } from "@/lib/api"
import { ipDaRequisicao } from "@/lib/acesso/limite"
import { aparelhoDaRequisicao, gravarAparelho } from "@/lib/acesso/aparelho"
import { AcessoService } from "@/lib/services/acesso.service"

// Confere o código: devolve o ticket e as contas daquele contato
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const aparelho = aparelhoDaRequisicao(request)
    const resultado = await AcessoService.verificarCodigo(
      { pedidoId: String(body.pedidoId ?? ""), codigo: String(body.codigo ?? "") },
      ipDaRequisicao(request.headers),
      aparelho.novo ? null : aparelho.valor,
    )
    return gravarAparelho(success(resultado), aparelho)
  } catch (error) {
    return handleApiError(error, "Erro ao conferir o código")
  }
}
