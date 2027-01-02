import { handleApiError, requireAuth, success } from "@/lib/api"
import { contadoresDoMenu } from "@/lib/queries/menu"

// Números do menu lateral, da barra inferior e do sino, conforme o papel de quem está logado
export async function GET() {
  try {
    const user = await requireAuth()
    return success(await contadoresDoMenu(user))
  } catch (error) {
    return handleApiError(error, "Erro ao carregar os contadores do menu")
  }
}
