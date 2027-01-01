import { NextRequest } from "next/server"
import { ApiError, handleApiError, requireRole, success } from "@/lib/api"
import { prisma } from "@/lib/prisma"
import { ConviteService } from "@/lib/services/convite.service"

// Envia (ou reenvia) o convite de uma pessoa. A secretaria, na própria escola; o admin da plataforma,
// para as contas de secretaria e de admin que ele cria.
export async function POST(_request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const user = await requireRole(["SECRETARY", "ADMIN"])
    const { userId } = await params
    const pessoa = await prisma.user.findUnique({ where: { id: userId }, select: { schoolId: true, role: true, isActive: true } })
    if (!pessoa) throw new ApiError(404, "Pessoa não encontrada")
    const podeEnviar =
      user.role === "ADMIN"
        ? ["SECRETARY", "ADMIN"].includes(pessoa.role)
        : pessoa.schoolId === user.schoolId && ["SECRETARY", "TEACHER", "PARENT"].includes(pessoa.role)
    if (!podeEnviar) throw new ApiError(403, "Sem permissão")
    if (pessoa.isActive && pessoa.role !== "PARENT") throw new ApiError(400, "Esta pessoa já entrou na plataforma")
    return success(await ConviteService.enviar(userId, user.id))
  } catch (error) {
    return handleApiError(error, "Erro ao enviar o convite")
  }
}
