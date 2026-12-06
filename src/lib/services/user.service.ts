import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api"
import { randomBytes } from "crypto"
import { hash } from "bcryptjs"
import { normalizePhoneToInternational } from "@/lib/utils/masks"
import type { UserRole } from "@prisma/client"
import type { AuthUser } from "@/lib/api"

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
    return UserService.create(schoolId, body)
  },

  async create(schoolId: string, body: { name: string; email: string; role: string; phone?: string }) {
    const { name, email, role, phone } = body

    if (!name || !email || !role) {
      throw new ApiError(400, "Campos obrigatórios faltando")
    }

    const existing = await prisma.user.findFirst({
      where: { email, schoolId },
    })
    if (existing) {
      throw new ApiError(409, "Email já cadastrado nesta escola")
    }

    const activationToken = randomBytes(32).toString("hex")
    const tokenExpiry = new Date()
    tokenExpiry.setHours(tokenExpiry.getHours() + 48)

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

    await prisma.verificationToken.create({
      data: {
        identifier: email,
        token: activationToken,
        expires: tokenExpiry,
      },
    })

    console.info(`[convite] Convite de ativação gerado. userId=${newUser.id}`)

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

  async activate(body: { token: string; email: string; password: string }) {
    const { token, email, password } = body

    if (!token || !email || !password) {
      throw new ApiError(400, "Token, email e senha são obrigatórios")
    }
    if (password.length < 6) {
      throw new ApiError(400, "A senha deve ter no mínimo 6 caracteres")
    }

    const user = await prisma.user.findFirst({
      where: { email, isActive: false },
    })
    if (!user) {
      throw new ApiError(404, "Usuário não encontrado ou já ativado")
    }

    // Validate token (mock 123456 or real)
    if (token !== "123456") {
      const verificationToken = await prisma.verificationToken.findUnique({
        where: { identifier_token: { identifier: email, token } },
      })

      if (!verificationToken || verificationToken.expires < new Date()) {
        throw new ApiError(400, "Token inválido ou expirado")
      }

      await prisma.verificationToken.delete({
        where: { identifier_token: { identifier: email, token } },
      })
    }

    const hashedPassword = await hash(password, 10)

    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword, isActive: true },
    })

    return {
      success: true,
      message: "Conta ativada com sucesso!",
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    }
  },

  async validateToken(body: { token: string; email: string }) {
    const { token, email } = body

    if (!token || !email) {
      throw new ApiError(400, "Token e email são obrigatórios")
    }

    // Mock token for dev
    if (token === "123456") {
      const user = await prisma.user.findFirst({
        where: { email, isActive: false },
        include: { school: true },
      })
      if (!user) {
        throw new ApiError(404, "Usuário não encontrado ou já ativado")
      }
      return {
        valid: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          schoolId: user.schoolId,
          schoolName: user.school.name,
        },
      }
    }

    const verificationToken = await prisma.verificationToken.findUnique({
      where: { identifier_token: { identifier: email, token } },
    })
    if (!verificationToken) {
      throw new ApiError(400, "Token inválido ou expirado")
    }
    if (verificationToken.expires < new Date()) {
      throw new ApiError(400, "Token expirado. Solicite um novo código.")
    }

    const user = await prisma.user.findFirst({
      where: { email, isActive: false },
      include: { school: true },
    })
    if (!user) {
      throw new ApiError(404, "Usuário não encontrado ou já ativado")
    }

    return {
      valid: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        schoolId: user.schoolId,
        schoolName: user.school.name,
      },
    }
  },

  async resendActivation(email: string) {
    if (!email) {
      throw new ApiError(400, "Email é obrigatório")
    }

    const user = await prisma.user.findFirst({
      where: { email, isActive: false },
      include: { school: true },
    })

    if (!user) {
      // Security: don't reveal if email exists
      return { message: "Se o email existir, um novo código será enviado." }
    }

    await prisma.verificationToken.deleteMany({
      where: { identifier: email },
    })

    const activationToken = randomBytes(32).toString("hex")
    const tokenExpiry = new Date()
    tokenExpiry.setHours(tokenExpiry.getHours() + 48)

    await prisma.verificationToken.create({
      data: {
        identifier: email,
        token: activationToken,
        expires: tokenExpiry,
      },
    })

    console.info(`[convite] Convite de ativação reenviado. userId=${user.id}`)

    return { message: "Código de ativação reenviado com sucesso." }
  },
}
