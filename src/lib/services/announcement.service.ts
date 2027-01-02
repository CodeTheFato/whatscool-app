import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { opcoesParaGravar } from "@/lib/feed/opcoes"
import { escolaImplantada } from "@/lib/acesso/implantacao"
import { recipientsWithPhone, sendWhatsappJobsBatch, type WhatsappJob } from "@/lib/aws/sqs"
import type { AuthUser } from "@/lib/api/auth"
import type { AnnouncementCategory, AnnouncementAudienceType, Prisma } from "@prisma/client"
import { getTeacherClassIds } from "@/lib/queries/classes"

interface CreateAnnouncementData {
  audienceType: string
  classId?: string
  studentId?: string
  title: string
  content?: string
  message?: string
  category: string
  notifyViaWhatsapp?: boolean
  allowReplies?: boolean
  requiresConfirmation?: boolean
  // Feed da escola (OpcoesDeInteracao em src/lib/feed/tipos.ts)
  permiteReacoes?: boolean
  pedePresenca?: boolean
  prazoDaPresenca?: string | null
}

// Quais comunicados cada pessoa da equipe pode ver.
// Secretaria e admin veem todos os da escola. A professora vê os da escola inteira,
// os das turmas dela e os que ela mesma enviou; comunicados individuais de outros
// remetentes (cobrança, por exemplo) ficam de fora.
async function staffVisibility(user: AuthUser): Promise<Prisma.AnnouncementWhereInput> {
  if (user.role !== "TEACHER") return { schoolId: user.schoolId }

  const classIds = await getTeacherClassIds(user.schoolId, user.id)
  return {
    schoolId: user.schoolId,
    OR: [
      { createdById: user.id },
      { audienceType: "ALL_SCHOOL" },
      { audienceType: "CLASS", classId: { in: classIds } },
    ],
  }
}

interface Publico {
  audienceType?: string
  classId?: string | null
  studentId?: string | null
}

/**
 * Valida o público de um comunicado para quem publica e devolve os responsáveis que vão recebê-lo,
 * com o telefone de cada um. Usado ao publicar e na prévia de quantas mensagens de WhatsApp sairão
 * (item 13 do QA), para as duas contas baterem.
 */
async function resolverPublico(user: AuthUser, { audienceType, classId, studentId }: Publico) {
  if (!audienceType || !["ALL_SCHOOL", "CLASS", "STUDENT"].includes(audienceType)) {
    throw new ApiError(400, "audienceType deve ser ALL_SCHOOL, CLASS ou STUDENT")
  }
  if (audienceType === "ALL_SCHOOL" && !["ADMIN", "SECRETARY"].includes(user.role)) {
    throw new ApiError(403, "Apenas secretaria pode enviar para toda a escola")
  }
  if (audienceType === "CLASS" && !classId) {
    throw new ApiError(400, "classId é obrigatório para turma")
  }
  if (audienceType === "CLASS" && studentId) {
    throw new ApiError(400, "studentId deve ser nulo para turma")
  }
  if (audienceType === "STUDENT" && !studentId) {
    throw new ApiError(400, "studentId é obrigatório para aluno específico")
  }

  // Teacher can only send to their own classes
  if (user.role === "TEACHER" && (audienceType === "CLASS" || audienceType === "STUDENT")) {
    const teacher = await prisma.teacher.findFirst({
      where: { userId: user.id, schoolId: user.schoolId },
      select: { id: true },
    })
    if (!teacher) throw new ApiError(403, "Professor não encontrado")

    if (audienceType === "CLASS") {
      const hasAccess = await prisma.classTeacher.findFirst({
        where: { teacherId: teacher.id, classId: classId!, schoolId: user.schoolId },
      })
      if (!hasAccess) throw new ApiError(403, "Você não tem acesso a esta turma")
    }

    if (audienceType === "STUDENT") {
      const targetStudent = await prisma.student.findFirst({
        where: { id: studentId!, schoolId: user.schoolId },
        select: { classId: true },
      })
      if (!targetStudent?.classId) throw new ApiError(404, "Aluno não encontrado ou sem turma")
      const hasAccess = await prisma.classTeacher.findFirst({
        where: { teacherId: teacher.id, classId: targetStudent.classId, schoolId: user.schoolId },
      })
      if (!hasAccess) throw new ApiError(403, "Você não tem acesso à turma deste aluno")
    }
  }

  // Resolve recipients
  let recipientUserIds: string[] = []
  const recipientPhoneMap = new Map<string, string | null>()

  const resolveParents = (studentList: { studentParents: { parent: { user: { id: string; phone: string | null } } }[] }[]) => {
    const parentIds = new Set<string>()
    for (const s of studentList) {
      for (const sp of s.studentParents) {
        parentIds.add(sp.parent.user.id)
        recipientPhoneMap.set(sp.parent.user.id, sp.parent.user.phone ?? null)
      }
    }
    return Array.from(parentIds)
  }

  const studentInclude = {
    studentParents: {
      include: { parent: { include: { user: { select: { id: true, phone: true } } } } },
    },
  } as const

  if (audienceType === "ALL_SCHOOL") {
    const students = await prisma.student.findMany({
      where: { schoolId: user.schoolId, status: "ACTIVE" },
      include: studentInclude,
    })
    recipientUserIds = resolveParents(students)
  } else if (audienceType === "CLASS") {
    const classRecord = await prisma.class.findFirst({
      where: { id: classId!, schoolId: user.schoolId },
      select: { id: true },
    })
    if (!classRecord) {
      throw new ApiError(404, "Turma não encontrada nesta escola")
    }

    const students = await prisma.student.findMany({
      where: { classId: classId!, schoolId: user.schoolId, status: "ACTIVE" },
      include: studentInclude,
    })
    recipientUserIds = resolveParents(students)
  } else {
    const student = await prisma.student.findFirst({
      where: { id: studentId!, schoolId: user.schoolId },
      include: studentInclude,
    })
    if (!student) {
      throw new ApiError(404, "Aluno não encontrado nesta escola")
    }
    recipientUserIds = resolveParents([student])
  }

  return { recipientUserIds, recipientPhoneMap }
}

export const AnnouncementService = {
  async listForStaff(user: AuthUser) {
    const announcements = await prisma.announcement.findMany({
      where: await staffVisibility(user),
      include: {
        creator: { select: { id: true, name: true, role: true } },
        class: { select: { id: true, name: true, grade: true } },
        student: { select: { id: true, user: { select: { name: true } } } },
        _count: { select: { conversations: true } },
        recipients: {
          where: { provider: "PLATFORM" },
          select: { readAt: true, confirmedAt: true },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    return announcements.map((a) => {
      const totalRecipients = a.recipients.length
      const totalRead = a.recipients.filter((r) => r.readAt !== null).length
      const totalConfirmed = a.recipients.filter((r) => r.confirmedAt !== null).length

      return {
        id: a.id,
        title: a.title,
        content: a.content,
        category: a.category,
        audienceType: a.audienceType,
        class: a.class,
        student: a.student,
        creator: a.creator,
        allowReplies: a.allowReplies,
        requiresConfirmation: a.requiresConfirmation,
        notifyViaWhatsapp: a.notifyViaWhatsapp,
        publishedAt: a.publishedAt,
        createdAt: a.createdAt,
        totalRecipients,
        totalRead,
        totalConfirmed,
        totalConversations: a._count.conversations,
      }
    })
  },

  async listForParent(userId: string) {
    const recipients = await prisma.announcementRecipient.findMany({
      where: { userId, provider: "PLATFORM" },
      include: {
        announcement: {
          include: {
            creator: { select: { id: true, name: true, role: true } },
            class: { select: { id: true, name: true, grade: true } },
            student: { select: { id: true, user: { select: { name: true } } } },
          },
        },
      },
      orderBy: { announcement: { createdAt: "desc" } },
    })

    return recipients.map((r) => ({
      id: r.announcement.id,
      title: r.announcement.title,
      content: r.announcement.content,
      category: r.announcement.category,
      audienceType: r.announcement.audienceType,
      class: r.announcement.class,
      student: r.announcement.student,
      creator: r.announcement.creator,
      publishedAt: r.announcement.publishedAt,
      createdAt: r.announcement.createdAt,
      allowReplies: r.announcement.allowReplies,
      requiresConfirmation: r.announcement.requiresConfirmation,
      notifyViaWhatsapp: r.announcement.notifyViaWhatsapp,
      provider: r.provider,
      status: r.status,
      readAt: r.readAt,
      confirmedAt: r.confirmedAt,
      deliveredAt: r.deliveredAt,
      unread: r.readAt === null,
    }))
  },

  /** Quantos responsáveis recebem o comunicado e quantas mensagens de WhatsApp sairiam (item 13 do QA). */
  async previewRecipients(user: AuthUser, publico: Publico) {
    const { recipientUserIds, recipientPhoneMap } = await resolverPublico(user, publico)
    const implantada = await escolaImplantada(user.schoolId)
    const mensagensWhatsapp = implantada ? recipientsWithPhone(recipientUserIds, recipientPhoneMap).length : 0
    return {
      responsaveis: recipientUserIds.length,
      mensagensWhatsapp,
      semTelefone: recipientUserIds.filter((id) => !recipientPhoneMap.get(id)).length,
      // Escola em implantação: nenhum WhatsApp sai até a secretaria enviar os convites
      emImplantacao: !implantada,
    }
  },

  async create(user: AuthUser, body: CreateAnnouncementData) {
    const {
      audienceType,
      classId,
      studentId,
      title,
      content,
      category,
      notifyViaWhatsapp = false,
      allowReplies = true,
      requiresConfirmation = false,
    } = body

    // Validations
    if (!title || !String(title).trim()) {
      throw new ApiError(400, "Título é obrigatório")
    }
    if (!content && !body.message) {
      throw new ApiError(400, "Mensagem é obrigatória")
    }
    if (!category) {
      throw new ApiError(400, "Categoria é obrigatória")
    }
    const opcoes = opcoesParaGravar(body)
    if ("erro" in opcoes) throw new ApiError(400, opcoes.erro)

    const { recipientUserIds, recipientPhoneMap } = await resolverPublico(user, { audienceType, classId, studentId })

    const messageBody = (content || body.message || "").trim()

    const school = await prisma.school.findUnique({
      where: { id: user.schoolId },
      select: { name: true },
    })

    if (recipientUserIds.length === 0) {
      throw new ApiError(422, "Nenhum responsável encontrado para os destinatários selecionados")
    }

    // Escola em implantação: o comunicado fica na plataforma, sem WhatsApp
    const implantada = notifyViaWhatsapp ? await escolaImplantada(user.schoolId) : false
    const whatsappRecipientIds = notifyViaWhatsapp && implantada ? recipientsWithPhone(recipientUserIds, recipientPhoneMap) : []

    // Persist in transaction
    const now = new Date()
    const result = await prisma.$transaction(async (tx) => {
      const announcement = await tx.announcement.create({
        data: {
          schoolId: user.schoolId,
          createdById: user.id,
          category: category as AnnouncementCategory,
          audienceType: audienceType as AnnouncementAudienceType,
          classId: audienceType === "CLASS" ? classId! : null,
          studentId: audienceType === "STUDENT" ? studentId! : null,
          title: String(title).trim(),
          content: messageBody,
          allowReplies: Boolean(allowReplies),
          requiresConfirmation: Boolean(requiresConfirmation),
          notifyViaWhatsapp: Boolean(notifyViaWhatsapp),
          ...opcoes,
          publishedAt: now,
        },
      })

      await tx.announcementRecipient.createMany({
        data: recipientUserIds.map((userId) => ({
          announcementId: announcement.id,
          userId,
          provider: "PLATFORM" as const,
          status: "SENT" as const,
          sentAt: now,
        })),
        skipDuplicates: true,
      })

      if (whatsappRecipientIds.length > 0) {
        await tx.announcementRecipient.createMany({
          data: whatsappRecipientIds.map((userId) => ({
            announcementId: announcement.id,
            userId,
            provider: "WHATSAPP" as const,
            status: "PENDING" as const,
            sentAt: null,
          })),
          skipDuplicates: true,
        })
      }

      return announcement
    })

    // SQS enqueue
    let queueResult = { enqueued: false, success: 0, failed: 0 }

    if (whatsappRecipientIds.length > 0) {
      const queueUrl = process.env.SQS_WHATSAPP_QUEUE_URL
      if (!queueUrl) {
        console.error(`[SQS] SQS_WHATSAPP_QUEUE_URL não configurada. announcementId=${result.id}`)
      } else {
        const jobs: WhatsappJob[] = whatsappRecipientIds.map((recipientUserId) => ({
          version: 1,
          type: "WHATSAPP_ANNOUNCEMENT",
          announcementId: result.id,
          schoolId: user.schoolId,
          schoolName: school?.name ?? null,
          createdById: user.id,
          recipientUserId,
          recipientPhone: recipientPhoneMap.get(recipientUserId) ?? null,
          audienceType,
          classId: audienceType === "CLASS" ? classId! : null,
          studentId: audienceType === "STUDENT" ? studentId! : null,
          category,
          title: result.title,
          content: result.content,
          allowReplies: Boolean(allowReplies),
          notifyViaWhatsapp: true as const,
          createdAt: new Date().toISOString(),
        }))

        try {
          const batchResult = await sendWhatsappJobsBatch(queueUrl, jobs)
          queueResult = { enqueued: true, success: batchResult.success, failed: batchResult.failed }
          console.log(`[SQS] Enqueued ${batchResult.success}/${batchResult.total} jobs for announcementId=${result.id}`)
        } catch (err) {
          console.error(`[SQS] Falha ao publicar jobs no SQS. announcementId=${result.id}`, err)
          queueResult = { enqueued: false, success: 0, failed: recipientUserIds.length }
        }
      }
    }

    const providers: string[] = ["PLATFORM"]
    if (notifyViaWhatsapp) providers.push("WHATSAPP")

    return {
      announcement: {
        id: result.id,
        title: result.title,
        content: result.content,
        category: result.category,
        audienceType: result.audienceType,
        classId: result.classId,
        studentId: result.studentId,
        allowReplies: result.allowReplies,
        requiresConfirmation: result.requiresConfirmation,
        notifyViaWhatsapp: result.notifyViaWhatsapp,
        allowReactions: result.allowReactions,
        requestsRsvp: result.requestsRsvp,
        rsvpDeadline: result.rsvpDeadline,
        publishedAt: result.publishedAt,
        createdAt: result.createdAt,
      },
      stats: {
        recipientsCount: recipientUserIds.length,
        providers,
        platform: { count: recipientUserIds.length, status: "SENT" },
        ...(notifyViaWhatsapp
          ? {
            whatsapp: {
              count: recipientUserIds.length,
              status: "PENDING",
              queueEnqueued: queueResult.enqueued,
              enqueuedCount: queueResult.success,
              failedCount: queueResult.failed,
            },
          }
          : {}),
      },
    }
  },

  async markRead(userId: string, announcementId: string) {
    const updated = await prisma.announcementRecipient.updateMany({
      where: { announcementId, userId, readAt: null },
      data: { readAt: new Date(), status: "READ" },
    })

    if (updated.count === 0) {
      const exists = await prisma.announcementRecipient.findFirst({
        where: { announcementId, userId },
      })
      if (!exists) {
        throw new ApiError(403, "Você não é destinatário deste comunicado")
      }
      return { message: "Comunicado já marcado como lido" }
    }

    return { message: "Comunicado marcado como lido" }
  },

  async confirm(userId: string, announcementId: string) {
    const announcement = await prisma.announcement.findUnique({
      where: { id: announcementId },
      select: { requiresConfirmation: true },
    })
    if (!announcement) {
      throw new ApiError(404, "Comunicado não encontrado")
    }
    if (!announcement.requiresConfirmation) {
      throw new ApiError(400, "Este comunicado não exige confirmação")
    }

    const now = new Date()
    const updated = await prisma.announcementRecipient.updateMany({
      where: { announcementId, userId, confirmedAt: null },
      data: { confirmedAt: now, status: "CONFIRMED" },
    })

    if (updated.count === 0) {
      const exists = await prisma.announcementRecipient.findFirst({
        where: { announcementId, userId },
      })
      if (!exists) {
        throw new ApiError(403, "Você não é destinatário deste comunicado")
      }
      return { message: "Comunicado já confirmado" }
    }

    // Auto-mark as read if not already
    await prisma.announcementRecipient.updateMany({
      where: { announcementId, userId, readAt: null },
      data: { readAt: now },
    })

    return { message: "Leitura confirmada" }
  },

  async getRecipientDetails(announcementId: string, user: AuthUser) {
    const announcement = await prisma.announcement.findFirst({
      where: { id: announcementId, ...(await staffVisibility(user)) },
      select: { id: true, requiresConfirmation: true },
    })
    if (!announcement) {
      throw new ApiError(404, "Comunicado não encontrado")
    }

    const recipients = await prisma.announcementRecipient.findMany({
      where: { announcementId, provider: "PLATFORM" },
      include: {
        user: { select: { id: true, name: true, avatar: true } },
      },
      orderBy: { createdAt: "asc" },
    })

    return {
      requiresConfirmation: announcement.requiresConfirmation,
      recipients: recipients.map((r) => ({
        userId: r.user.id,
        name: r.user.name,
        avatar: r.user.avatar,
        status: r.status,
        readAt: r.readAt,
        confirmedAt: r.confirmedAt,
      })),
    }
  },

  async reply(user: AuthUser, announcementId: string, message: string) {
    if (!message || !message.trim()) {
      throw new ApiError(400, "Mensagem não pode estar vazia")
    }

    const announcement = await prisma.announcement.findUnique({
      where: { id: announcementId },
      include: { recipients: { where: { userId: user.id }, take: 1 } },
    })

    if (!announcement) {
      throw new ApiError(404, "Comunicado não encontrado")
    }
    if (announcement.recipients.length === 0) {
      throw new ApiError(403, "Você não é destinatário deste comunicado")
    }

    const staffUserId = announcement.createdById

    const result = await prisma.$transaction(async (tx) => {
      let conversation = await tx.conversation.findUnique({
        where: {
          announcementId_parentUserId: {
            announcementId,
            parentUserId: user.id,
          },
        },
      })

      if (!conversation) {
        conversation = await tx.conversation.create({
          data: {
            schoolId: user.schoolId,
            announcementId,
            parentUserId: user.id,
            status: "OPEN",
          },
        })

        await tx.conversationParticipant.createMany({
          data: [
            { conversationId: conversation.id, userId: staffUserId },
            { conversationId: conversation.id, userId: user.id },
          ],
        })
      }

      const msg = await tx.conversationMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: user.id,
          body: message.trim(),
        },
        include: {
          sender: { select: { id: true, name: true, role: true, avatar: true } },
        },
      })

      await tx.conversationParticipant.update({
        where: {
          conversationId_userId: {
            conversationId: conversation.id,
            userId: user.id,
          },
        },
        data: { lastReadAt: new Date() },
      })

      await tx.conversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() },
      })

      return { conversation, message: msg }
    })

    return {
      conversationId: result.conversation.id,
      message: {
        id: result.message.id,
        content: result.message.body,
        createdAt: result.message.createdAt,
        sender: result.message.sender,
      },
    }
  },
}
