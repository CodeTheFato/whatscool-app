import { prisma } from "@/lib/prisma"
import type { Prisma } from "@prisma/client"
import { ApiError } from "@/lib/api/errors"
import { unmask, normalizePhoneToInternational } from "@/lib/utils/masks"
import { normalizarEmail } from "@/lib/acesso/destino"
import { ConviteService } from "./convite.service"
import { CelularService } from "./celular.service"
import { ImplantacaoService } from "./implantacao.service"
import { getSchoolStudents, getTeacherStudents } from "@/lib/queries/students"
import type { z } from "zod"
import type { studentFormSchema, studentUpdateSchema } from "@/lib/validations/student"

type StudentCreateData = z.infer<typeof studentFormSchema>
type StudentUpdateData = z.infer<typeof studentUpdateSchema>
type DadosDoResponsavel = StudentCreateData["guardian1"]

// Liga o responsável ao aluno. Um irmão reaproveita o responsável já cadastrado na escola:
// mesmo celular e mesmo nome, ou mesmo e-mail. O e-mail é opcional (o responsável entra pelo celular).
async function vincularResponsavel(
  tx: Prisma.TransactionClient,
  schoolId: string,
  studentId: string,
  responsavel: DadosDoResponsavel,
  ordem: 1 | 2,
): Promise<{ userId: string; nome: string; email: string | null; novo: boolean }> {
  const phone = normalizePhoneToInternational(responsavel.phone)
  const email = responsavel.email ? normalizarEmail(responsavel.email) : null
  const nome = responsavel.name.trim()

  const existente = await tx.user.findFirst({
    where: {
      schoolId,
      role: "PARENT",
      OR: [
        { phone, name: { equals: nome, mode: "insensitive" } },
        ...(email ? [{ email: { equals: email, mode: "insensitive" as const } }] : []),
      ],
    },
    include: { parent: true },
  })
  if (existente?.parent) {
    await tx.studentParent.create({
      data: { studentId, parentId: existente.parent.id, kinship: responsavel.kinship, isPrimary: ordem === 1 },
    })
    return { userId: existente.id, nome: existente.name, email: existente.email, novo: false }
  }

  if (email) {
    const outro = await tx.user.findFirst({ where: { email: { equals: email, mode: "insensitive" }, schoolId } })
    if (outro) throw new ApiError(409, `Email do responsável ${ordem} já cadastrado nesta escola`)
  }

  const usuario = await tx.user.create({
    data: { name: nome, email, password: "", role: "PARENT", phone, schoolId, isActive: false },
  })
  const parent = await tx.parent.create({
    data: { userId: usuario.id, schoolId, cpf: responsavel.cpf ? unmask(responsavel.cpf) : null },
  })
  await tx.studentParent.create({
    data: { studentId, parentId: parent.id, kinship: responsavel.kinship, isPrimary: ordem === 1 },
  })
  return { userId: usuario.id, nome: usuario.name, email: usuario.email, novo: true }
}

export const StudentService = {
  async list(schoolId: string) {
    return getSchoolStudents(schoolId)
  },

  async listByTeacher(schoolId: string, userId: string) {
    return getTeacherStudents(schoolId, userId)
  },

  async getById(schoolId: string, id: string) {
    const student = await prisma.student.findFirst({
      where: { id, schoolId },
      include: {
        user: {
          select: { id: true, name: true, email: true, phone: true, isActive: true },
        },
        class: { select: { id: true, name: true } },
        studentParents: {
          include: {
            parent: {
              include: {
                user: {
                  select: { id: true, name: true, email: true, phone: true, isActive: true },
                },
              },
            },
          },
          orderBy: { isPrimary: "desc" },
        },
      },
    })

    if (!student) {
      throw new ApiError(404, "Aluno não encontrado")
    }

    return {
      id: student.id,
      userId: student.userId,
      name: student.user.name,
      email: student.user.email,
      phone: student.user.phone,
      registrationId: student.registrationId,
      dateOfBirth: student.dateOfBirth
        ? new Date(student.dateOfBirth).toISOString().split("T")[0]
        : null,
      cpf: student.cpf,
      healthInfo: student.healthInfo,
      status: student.status,
      isActive: student.user.isActive,
      classId: student.classId,
      className: student.class?.name ?? null,
      parents: student.studentParents.map((sp) => ({
        id: sp.parent.id,
        userId: sp.parent.userId,
        name: sp.parent.user.name,
        email: sp.parent.user.email,
        phone: sp.parent.user.phone,
        kinship: sp.kinship,
        cpf: sp.parent.cpf,
        isActive: sp.parent.user.isActive,
      })),
      createdAt: student.createdAt,
      updatedAt: student.updatedAt,
    }
  },

  async create(schoolId: string, raw: Record<string, unknown>, data: StudentCreateData, autorId: string | null = null) {
    // Check email uniqueness (only if email provided)
    if (data.email) {
      const existingStudentUser = await prisma.user.findFirst({
        where: { email: data.email, schoolId },
      })
      if (existingStudentUser) {
        throw new ApiError(409, "Email do aluno já cadastrado nesta escola")
      }
    }

    // Check registration ID (only if provided)
    if (data.registrationId) {
      const existingStudent = await prisma.student.findFirst({
        where: { registrationId: data.registrationId, schoolId },
      })
      if (existingStudent) {
        throw new ApiError(409, "Matrícula já cadastrada nesta escola")
      }
    }

    // Validate class
    if (data.classId) {
      const classExists = await prisma.class.findFirst({
        where: { id: data.classId, schoolId },
      })
      if (!classExists) {
        throw new ApiError(404, "Turma não encontrada")
      }
    }

    // Create in transaction
    const result = await prisma.$transaction(async (tx) => {
      const studentUser = await tx.user.create({
        data: {
          name: data.name,
          email: data.email || null,
          password: "",
          role: "STUDENT",
          phone: data.phone ? normalizePhoneToInternational(data.phone) : null,
          school: { connect: { id: schoolId } },
          isActive: false,
        },
      })

      const newStudent = await tx.student.create({
        data: {
          userId: studentUser.id,
          schoolId,
          registrationId: data.registrationId || null,
          dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : new Date(),
          cpf: data.cpf || null,
          address: data.address || null,
          city: data.city || null,
          state: data.state || null,
          zipCode: data.zipCode || null,
          healthInfo: data.healthInfo || null,
          classId: data.classId || null,
          status: "ACTIVE",
        },
      })

      const guardian1User = await vincularResponsavel(tx, schoolId, newStudent.id, data.guardian1, 1)
      const guardian2User = data.guardian2 ? await vincularResponsavel(tx, schoolId, newStudent.id, data.guardian2, 2) : null

      return { studentUser, student: newStudent, guardian1User, guardian2User }
    })

    // Sem token, nome ou e-mail no log: em produção ele vai para a hospedagem (item 3 do QA).
    console.info(`[cadastro] Aluno cadastrado. studentId=${result.student.id} responsaveis=${result.guardian2User ? 2 : 1}`)

    // Depois da implantação, os responsáveis novos recebem o convite na hora
    const novos = [result.guardian1User, result.guardian2User].filter((g): g is NonNullable<typeof g> => Boolean(g?.novo))
    const convites = (await ImplantacaoService.escolaImplantada(schoolId))
      ? await Promise.all(novos.map((g) => ConviteService.enviarSemFalhar(g.userId, autorId)))
      : []

    return {
      student: {
        id: result.student.id,
        name: result.studentUser.name,
        email: result.studentUser.email,
        registrationId: result.student.registrationId,
      },
      guardians: {
        guardian1: {
          name: result.guardian1User.nome,
          email: result.guardian1User.email,
        },
        guardian2: result.guardian2User
          ? { name: result.guardian2User.nome, email: result.guardian2User.email }
          : null,
      },
      convitesEnviados: convites.filter((c) => c.enviado).length,
      message: convites.length > 0
        ? "Aluno cadastrado. Os responsáveis receberam o convite pelo WhatsApp."
        : "Aluno e responsáveis cadastrados com sucesso.",
    }
  },

  async update(schoolId: string, id: string, data: StudentUpdateData, autorId: string | null = null) {
    const student = await prisma.student.findFirst({
      where: { id, schoolId },
      include: {
        user: true,
        studentParents: {
          include: { parent: { include: { user: true } } },
          orderBy: { isPrimary: "desc" },
        },
      },
    })
    if (!student) {
      throw new ApiError(404, "Aluno não encontrado")
    }

    // Check registration ID uniqueness (only if provided)
    if (data.registrationId && data.registrationId !== student.registrationId) {
      const dup = await prisma.student.findFirst({
        where: { registrationId: data.registrationId, schoolId, id: { not: id } },
      })
      if (dup) {
        throw new ApiError(409, "Matrícula já cadastrada nesta escola")
      }
    }

    // Check email uniqueness (only if provided)
    if (data.email && data.email !== student.user.email) {
      const dup = await prisma.user.findFirst({
        where: { email: data.email, schoolId, id: { not: student.userId } },
      })
      if (dup) {
        throw new ApiError(409, "Email do aluno já cadastrado nesta escola")
      }
    }

    // Validate class
    if (data.classId) {
      const cls = await prisma.class.findFirst({
        where: { id: data.classId, schoolId },
      })
      if (!cls) {
        throw new ApiError(404, "Turma não encontrada")
      }
    }

    const cleanPhone = data.phone ? normalizePhoneToInternational(data.phone) : null
    const cleanCpf = data.cpf ? unmask(data.cpf) : null

    const result = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: student.userId },
        data: { name: data.name, email: data.email || null, phone: cleanPhone },
      })

      const updatedStudent = await tx.student.update({
        where: { id },
        data: {
          registrationId: data.registrationId || null,
          dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
          cpf: cleanCpf,
          healthInfo: data.healthInfo ?? null,
          classId: data.classId || null,
          status: data.status ?? undefined,
        },
      })

      // Celular trocado pela escola: registrado depois da transação (avisa o número antigo e reenvia o convite)
      const trocas: { userId: string; antigo: string | null; novo: string | null }[] = []

      const atualizarResponsavel = async (
        sp: (typeof student.studentParents)[number],
        dados: NonNullable<StudentUpdateData["guardian2"]>,
        ordem: 1 | 2,
      ) => {
        const email = dados.email ? normalizarEmail(dados.email) : null
        const telefone = normalizePhoneToInternational(dados.phone)
        if (email && email !== (sp.parent.user.email ?? "").toLowerCase()) {
          const dup = await tx.user.findFirst({
            where: { email: { equals: email, mode: "insensitive" }, schoolId, id: { not: sp.parent.userId } },
          })
          if (dup) throw new ApiError(409, `Email do responsável ${ordem} já cadastrado nesta escola`)
        }
        await tx.user.update({
          where: { id: sp.parent.userId },
          data: { name: dados.name, email, phone: telefone },
        })
        await tx.parent.update({
          where: { id: sp.parent.id },
          data: { cpf: dados.cpf ? unmask(dados.cpf) : null },
        })
        await tx.studentParent.update({ where: { id: sp.id }, data: { kinship: dados.kinship } })
        if (telefone !== sp.parent.user.phone) {
          trocas.push({ userId: sp.parent.userId, antigo: sp.parent.user.phone, novo: telefone })
        }
      }

      const existingSP1 = student.studentParents[0]
      if (existingSP1) await atualizarResponsavel(existingSP1, data.guardian1, 1)

      // Responsável 2: atualiza, cria (ou reaproveita o de um irmão) ou remove o vínculo
      const existingSP2 = student.studentParents[1]
      let novoResponsavel: { userId: string; novo: boolean } | null = null

      if (data.guardian2) {
        if (existingSP2) {
          await atualizarResponsavel(existingSP2, data.guardian2, 2)
        } else {
          novoResponsavel = await vincularResponsavel(tx, schoolId, id, { ...data.guardian2, email: data.guardian2.email ?? "" }, 2)
        }
      } else if (existingSP2) {
        await tx.studentParent.delete({ where: { id: existingSP2.id } })

        // Sem outro filho na escola, a conta do responsável sai junto
        const otherLinks = await tx.studentParent.findMany({
          where: { parentId: existingSP2.parent.id },
        })
        if (otherLinks.length === 0) {
          await tx.parent.delete({ where: { id: existingSP2.parent.id } })
          await tx.user.delete({ where: { id: existingSP2.parent.userId } })
        }
      }

      return { updatedStudent, trocas, novoResponsavel }
    })

    for (const troca of result.trocas) {
      await CelularService.registrarTrocaPelaEscola({ ...troca, autorId, schoolId })
    }
    if (result.novoResponsavel?.novo && (await ImplantacaoService.escolaImplantada(schoolId))) {
      await ConviteService.enviarSemFalhar(result.novoResponsavel.userId, autorId)
    }

    return { message: "Aluno atualizado com sucesso", studentId: result.updatedStudent.id }
  },
}
