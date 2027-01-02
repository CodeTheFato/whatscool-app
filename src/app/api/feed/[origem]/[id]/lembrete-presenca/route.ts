import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDaEscola } from "@/lib/feed/escola"
import { EQUIPE, lerPost, type ParametrosDoPost } from "@/lib/feed/rotas"

// WhatsApp para os responsáveis que ainda não confirmaram a presença
export async function POST(_request: Request, contexto: ParametrosDoPost) {
  try {
    const user = await requireRole(EQUIPE)
    const { origem, id } = await lerPost(contexto)
    return success(await FeedDaEscola.lembreteDePresenca(user, origem, id))
  } catch (error) {
    return handleApiError(error, "Erro ao enviar o lembrete de presença")
  }
}
