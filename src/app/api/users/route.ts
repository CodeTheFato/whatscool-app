import { NextRequest } from "next/server"
import { requireRole, handleApiError, success, created } from "@/lib/api"
import { UserService } from "@/lib/services/user.service"

export async function GET() {
  try {
    // Só a administração da escola: os dados trazem e-mail, telefone e documentos (item 25 do QA)
    const user = await requireRole(["ADMIN", "SECRETARY"])
    const users = await UserService.list(user.schoolId)
    return success(users)
  } catch (error) {
    return handleApiError(error, "Erro ao buscar usuários")
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireRole(["ADMIN", "SECRETARY"])
    const body = await request.json()
    const result = await UserService.create(user.schoolId, body)
    return created(result)
  } catch (error) {
    return handleApiError(error, "Erro ao criar usuário")
  }
}
