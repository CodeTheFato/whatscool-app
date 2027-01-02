import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDoResponsavel } from "@/lib/feed/responsavel"
import { RESPONSAVEL } from "@/lib/feed/rotas"

// O bloco "Precisa de você" no topo do feed do responsável
export async function GET() {
  try {
    const user = await requireRole(RESPONSAVEL)
    return success(await FeedDoResponsavel.precisaDeVoce(user))
  } catch (error) {
    return handleApiError(error, "Erro ao carregar as pendências")
  }
}
