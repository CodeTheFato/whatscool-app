import { NextRequest } from "next/server"
import { requireRole, handleApiError, success } from "@/lib/api"
import { FeedDaEscola } from "@/lib/feed/escola"
import { EQUIPE } from "@/lib/feed/rotas"

// Feed da escola (por turma, com ?turma=), com o resumo de cada post
export async function GET(request: NextRequest) {
  try {
    const user = await requireRole(EQUIPE)
    const { searchParams } = new URL(request.url)
    const pagina = await FeedDaEscola.pagina(user, {
      turma: searchParams.get("turma"),
      cursor: searchParams.get("cursor"),
      limite: searchParams.get("limite"),
    })
    return success(pagina)
  } catch (error) {
    return handleApiError(error, "Erro ao carregar o feed da escola")
  }
}
