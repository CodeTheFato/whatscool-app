import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDoResponsavel } from "@/lib/feed/responsavel"
import { RESPONSAVEL, lerCorpo, lerPost, type ParametrosDoPost } from "@/lib/feed/rotas"

// Confirmação de presença de um filho: { studentId, resposta: "VOU" | "NAO_VOU", pessoas }
export async function PUT(request: Request, contexto: ParametrosDoPost) {
  try {
    const user = await requireRole(RESPONSAVEL)
    const { origem, id } = await lerPost(contexto)
    return success(await FeedDoResponsavel.responderPresenca(user, origem, id, await lerCorpo(request)))
  } catch (error) {
    return handleApiError(error, "Erro ao confirmar a presença")
  }
}
