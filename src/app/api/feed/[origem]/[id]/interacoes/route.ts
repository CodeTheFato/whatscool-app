import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDaEscola } from "@/lib/feed/escola"
import { EQUIPE, lerPost, type ParametrosDoPost } from "@/lib/feed/rotas"

// Quem reagiu e quem confirmou presença. Só a escola vê.
export async function GET(_request: Request, contexto: ParametrosDoPost) {
  try {
    const user = await requireRole(EQUIPE)
    const { origem, id } = await lerPost(contexto)
    return success(await FeedDaEscola.interacoes(user, origem, id))
  } catch (error) {
    return handleApiError(error, "Erro ao carregar as interações do post")
  }
}
