import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDoResponsavel } from "@/lib/feed/responsavel"
import { FeedDaEscola } from "@/lib/feed/escola"
import { EQUIPE, RESPONSAVEL, lerPost, type ParametrosDoPost } from "@/lib/feed/rotas"

// Um post: o responsável recebe o ItemDoFeed (o link do WhatsApp abre aqui); a equipe, o
// ItemDoFeedDaEscola, com o resumo.
export async function GET(_request: Request, contexto: ParametrosDoPost) {
  try {
    const user = await requireRole([...RESPONSAVEL, ...EQUIPE])
    const { origem, id } = await lerPost(contexto)
    const item = user.role === "PARENT" ? await FeedDoResponsavel.item(user, origem, id) : await FeedDaEscola.item(user, origem, id)
    return success(item)
  } catch (error) {
    return handleApiError(error, "Erro ao carregar o post")
  }
}
