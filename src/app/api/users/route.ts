import { NextRequest } from "next/server"
import { requireRole, handleApiError, success, created } from "@/lib/api"
import { UserService } from "@/lib/services/user.service"

export async function GET() {
  try {
    // Só a administração da escola: os dados trazem e-mail, telefone e documentos (item 25 do QA)
    const user = await requireRole(["ADMIN", "SECRETARY"])
    // O admin da plataforma vê todas as escolas (decisão do item 11 do QA)
    const users = user.role === "ADMIN" ? await UserService.listAll() : await UserService.list(user.schoolId)
    return success(users)
  } catch (error) {
    return handleApiError(error, "Erro ao buscar usuários")
  }
}

export async function POST(request: NextRequest) {
  try {
    // Só o admin da plataforma, e só para contas de secretaria ou de admin. Antes a secretaria
    // também chegava aqui e podia criar uma conta ADMIN, que agora vale para todas as escolas.
    const user = await requireRole(["ADMIN"])
    const body = await request.json()
    const result = await UserService.createAccount(user, body)
    return created(result)
  } catch (error) {
    return handleApiError(error, "Erro ao criar usuário")
  }
}
