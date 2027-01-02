import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDoResponsavel } from "@/lib/feed/responsavel"
import { RESPONSAVEL, lerPost, type ParametrosDoPost } from "@/lib/feed/rotas"

export async function POST(_request: Request, contexto: ParametrosDoPost) {
  try {
    const user = await requireRole(RESPONSAVEL)
    const { origem, id } = await lerPost(contexto)
    return success(await FeedDoResponsavel.marcarLido(user, origem, id))
  } catch (error) {
    return handleApiError(error, "Erro ao marcar o post como lido")
  }
}
