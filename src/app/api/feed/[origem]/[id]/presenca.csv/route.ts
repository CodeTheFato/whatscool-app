import { requireRole, handleApiError } from "@/lib/api"
import { FeedDaEscola } from "@/lib/feed/escola"
import { EQUIPE, lerPost, type ParametrosDoPost } from "@/lib/feed/rotas"

// Lista de presença em CSV (UTF-8 com BOM e ponto e vírgula: abre direto no Excel em português)
export async function GET(_request: Request, contexto: ParametrosDoPost) {
  try {
    const user = await requireRole(EQUIPE)
    const { origem, id } = await lerPost(contexto)
    const { arquivo, conteudo } = await FeedDaEscola.presencaEmCsv(user, origem, id)
    return new Response(conteudo, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${arquivo}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    return handleApiError(error, "Erro ao exportar a lista de presença")
  }
}
