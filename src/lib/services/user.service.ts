import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { normalizarEmail } from "@/lib/acesso/destino"
import { ConviteService } from "./convite.service"
import { normalizePhoneToInternational } from "@/lib/utils/masks"
import type { UserRole } from "@prisma/client"
import type { AuthUser } from "@/lib/api/auth"

// Contas que o admin da plataforma cria pela tela de usuários (decisão do item 11 do QA).
// Professores, alunos e responsáveis entram pelos cadastros da secretaria.
const PAPEIS_CRIADOS_PELO_ADMIN = ["SECRETARY", "ADMIN"]

const CAMPOS_DA_LISTA = {
  id: true,
  name: true,
  email: true,
  role: true,
  phone: true,
  isActive: true,
  createdAt: true,
  avatar: true,
  school: { select: { id: true, name: true } },
} as const

export const UserService = {
  async list(schoolId: string) {
    return prisma.user.findMany({
      where: { schoolId },
      select: CAMPOS_DA_LISTA,
      orderBy: { createdAt: "desc" },
    })
  },

  // O admin da plataforma vê as contas de todas as escolas.
  async listAll() {
    return prisma.user.findMany({
      select: CAMPOS_DA_LISTA,
      orderBy: [{ school: { name: "asc" } }, { createdAt: "desc" }],
    })
  },

  // Conta de secretaria (na escola escolhida) ou de outro admin da plataforma (na escola do próprio admin).
  async createAccount(admin: AuthUser, body: { name: string; email: string; role: string; phone?: string; schoolId?: string }) {
    if (!PAPEIS_CRIADOS_PELO_ADMIN.includes(body.role)) {
      throw new ApiError(400, "Por aqui só se criam contas de secretaria ou de admin da plataforma")
    }
    const schoolId = body.role === "SECRETARY" ? body.schoolId : admin.schoolId
    if (!schoolId) {
      throw new ApiError(400, "Escolha a escola da secretaria")
    }
    const school = await prisma.school.findUnique({ where: { id: schoolId }, select: { id: true } })
    if (!school) {
      throw new ApiError(404, "Escola não encontrada")
    }
    const resultado = await UserService.create(schoolId, body)
    // A secretaria precisa entrar para implantar a escola: o convite sai na hora
    const convite = await ConviteService.enviarSemFalhar(resultado.user.id, admin.id)
    return { ...resultado, convite }
  },

  async create(schoolId: string, body: { name: string; email: string; role: string; phone?: string }) {
    const { name, role, phone } = body
    const email = body.email ? normalizarEmail(body.email) : ""

    if (!name || !email || !role) {
      throw new ApiError(400, "Campos obrigatórios faltando")
    }

    const existing = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, schoolId },
    })
    if (existing) {
      throw new ApiError(409, "Email já cadastrado nesta escola")
    }

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: "",
        role: role as UserRole,
        phone: phone ? normalizePhoneToInternational(phone) : null,
        schoolId,
        isActive: false,
      },
    })

    return {
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
      },
      message: "Usuário criado. A conta fica aguardando ativação.",
    }
  },
}
