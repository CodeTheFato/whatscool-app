import { NextRequest } from "next/server"
import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDoResponsavel } from "@/lib/feed/responsavel"
import { RESPONSAVEL } from "@/lib/feed/rotas"

// Feed do responsável: comunicados e atividades numa linha do tempo, paginada por cursor.
export async function GET(request: NextRequest) {
  try {
    const user = await requireRole(RESPONSAVEL)
    const { searchParams } = new URL(request.url)
    const pagina = await FeedDoResponsavel.pagina(user, {
      cursor: searchParams.get("cursor"),
      limite: searchParams.get("limite"),
      filho: searchParams.get("filho"),
    })
    return success(pagina)
  } catch (error) {
    return handleApiError(error, "Erro ao carregar o feed")
  }
}
