import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDoResponsavel } from "@/lib/feed/responsavel"
import { RESPONSAVEL, lerCorpo, lerPost, type ParametrosDoPost } from "@/lib/feed/rotas"

// Reagir (ou trocar a reação): { reacao: "CORACAO" | "PALMAS" | "RISO" | "UAU" | "OBRIGADO" }
export async function PUT(request: Request, contexto: ParametrosDoPost) {
  try {
    const user = await requireRole(RESPONSAVEL)
    const { origem, id } = await lerPost(contexto)
    return success(await FeedDoResponsavel.reagir(user, origem, id, await lerCorpo(request)))
  } catch (error) {
    return handleApiError(error, "Erro ao reagir ao post")
  }
}

export async function DELETE(_request: Request, contexto: ParametrosDoPost) {
  try {
    const user = await requireRole(RESPONSAVEL)
    const { origem, id } = await lerPost(contexto)
    return success(await FeedDoResponsavel.tirarReacao(user, origem, id))
  } catch (error) {
    return handleApiError(error, "Erro ao tirar a reação")
  }
}
