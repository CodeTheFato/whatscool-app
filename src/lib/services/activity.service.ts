import { randomUUID } from "node:crypto"
import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { agruparPorEnvio, leiturasDoEnvio, primeiraLeitura, turmasDoEnvio } from "@/lib/activities/envio"
import { escolaImplantada } from "@/lib/acesso/implantacao"
import { recipientsWithPhone, sendWhatsappJobsBatch, type WhatsappJob } from "@/lib/aws/sqs"
import { opcoesParaGravar } from "@/lib/feed/opcoes"
import { lerDataDaAtividade } from "@/lib/utils/datas"
import type { ActivityFormValues } from "@/lib/validations/activity"
import type { ActivityType } from "@prisma/client"

// Só a data ("2027-01-10", do campo de data) vira 12:00 UTC daquele dia (src/lib/utils/datas.ts)
function dataOuNulo(valor: string | null | undefined): Date | null {
  if (!valor || !valor.trim()) return null
  const data = lerDataDaAtividade(valor)
  if (Number.isNaN(data.getTime())) throw new ApiError(400, "Data inválida")
  return data
}

export const ActivityService = {
  async create(schoolId: string, teacherId: string, userId: string, data: ActivityFormValues) {
    const {
      type,
      classId,
      subjectId,
      title,
      description,
      dueDate,
      maxScore,
      sendToParents = false,
      notifyWhatsapp = false,
      aiGenerated = false,
    } = data
    const opcoes = opcoesParaGravar(data)
    if ("erro" in opcoes) throw new ApiError(400, opcoes.erro)
    const dataDaAtividade = dataOuNulo(dueDate)

    // Validar que o professor pertence à turma
    const classTeacher = await prisma.classTeacher.findFirst({
      where: { schoolId, teacherId, classId },
    })
    if (!classTeacher) {
      throw new ApiError(403, "Você não é professor desta turma")
    }

    // Validar disciplina se informada
    if (subjectId) {
      const subject = await prisma.subject.findFirst({
        where: { id: subjectId, schoolId },
      })
      if (!subject) {
        throw new ApiError(404, "Disciplina não encontrada nesta escola")
      }
    }

    const school = await prisma.school.findUnique({
      where: { id: schoolId },
      select: { name: true },
    })

    // Resolver recipientes (pais ativos da turma)
    let recipientUserIds: string[] = []
    const recipientPhoneMap = new Map<string, string | null>()

    if (sendToParents) {
      const students = await prisma.student.findMany({
        where: { classId, schoolId, status: "ACTIVE" },
        include: {
          studentParents: {
            include: {
              parent: {
                include: {
                  user: { select: { id: true, phone: true } },
                },
              },
            },
          },
        },
      })

      const parentIds = new Set<string>()
      for (const s of students) {
        for (const sp of s.studentParents) {
          parentIds.add(sp.parent.user.id)
          recipientPhoneMap.set(sp.parent.user.id, sp.parent.user.phone ?? null)
        }
      }
      recipientUserIds = Array.from(parentIds)

      if (recipientUserIds.length === 0) {
        throw new ApiError(422, "Nenhum responsável encontrado nesta turma")
      }
    }

    // Escola em implantação: o registro fica na plataforma, sem WhatsApp
    const implantada = sendToParents && notifyWhatsapp ? await escolaImplantada(schoolId) : false
    const whatsappRecipientIds =
      sendToParents && notifyWhatsapp && implantada ? recipientsWithPhone(recipientUserIds, recipientPhoneMap) : []

    // Persistir em transação
    const now = new Date()
    const result = await prisma.$transaction(async (tx) => {
      const activity = await tx.activity.create({
        data: {
          schoolId,
          teacherId,
          classId,
          subjectId: subjectId || null,
          title: title.trim(),
          description: description.trim(),
          type: type as ActivityType,
          dueDate: dataDaAtividade,
          maxScore: maxScore ?? null,
          sendToParents,
          notifyWhatsapp: sendToParents && notifyWhatsapp,
          aiGenerated,
          ...opcoes,
          publishedAt: sendToParents ? now : null,
        },
      })

      if (sendToParents && recipientUserIds.length > 0) {
        await tx.activityRecipient.createMany({
          data: recipientUserIds.map((uid) => ({
            activityId: activity.id,
            userId: uid,
            provider: "PLATFORM" as const,
            status: "SENT" as const,
          })),
          skipDuplicates: true,
        })

        if (whatsappRecipientIds.length > 0) {
          await tx.activityRecipient.createMany({
            data: whatsappRecipientIds.map((uid) => ({
              activityId: activity.id,
              userId: uid,
              provider: "WHATSAPP" as const,
              status: "PENDING" as const,
            })),
            skipDuplicates: true,
          })
        }
      }

      return activity
    })

    // SQS enqueue (best-effort)
    let queueResult = { enqueued: false, success: 0, failed: 0 }

    if (whatsappRecipientIds.length > 0) {
      const queueUrl = process.env.SQS_WHATSAPP_QUEUE_URL
      if (!queueUrl) {
        console.error(`[SQS] SQS_WHATSAPP_QUEUE_URL não configurada. activityId=${result.id}`)
      } else {
        const jobs: WhatsappJob[] = whatsappRecipientIds.map((recipientUserId) => ({
          version: 1,
          type: "WHATSAPP_ACTIVITY",
          announcementId: result.id,
          schoolId,
          schoolName: school?.name ?? null,
          createdById: userId,
          recipientUserId,
          recipientPhone: recipientPhoneMap.get(recipientUserId) ?? null,
          audienceType: "CLASS",
          classId,
          studentId: null,
          category: type,
          title: result.title,
          content: result.description,
          allowReplies: false,
          notifyViaWhatsapp: true as const,
          createdAt: new Date().toISOString(),
        }))

        try {
          const batchResult = await sendWhatsappJobsBatch(queueUrl, jobs)
          queueResult = { enqueued: true, success: batchResult.success, failed: batchResult.failed }
        } catch (err) {
          console.error(`[SQS] Falha ao publicar jobs. activityId=${result.id}`, err)
        }
      }
    }

    return {
      activity: {
        id: result.id,
        title: result.title,
        description: result.description,
        type: result.type,
        dueDate: result.dueDate,
        maxScore: result.maxScore,
        sendToParents: result.sendToParents,
        notifyWhatsapp: result.notifyWhatsapp,
        aiGenerated: result.aiGenerated,
        allowReactions: result.allowReactions,
        requestsRsvp: result.requestsRsvp,
        rsvpDeadline: result.rsvpDeadline,
        publishedAt: result.publishedAt,
        createdAt: result.createdAt,
      },
      stats: {
        recipientsCount: recipientUserIds.length,
        ...(sendToParents && notifyWhatsapp
          ? {
              whatsapp: {
                queueEnqueued: queueResult.enqueued,
                enqueuedCount: queueResult.success,
                failedCount: queueResult.failed,
              },
            }
          : {}),
      },
    }
  },

  async createSchoolEvent(schoolId: string, userId: string, data: {
    title: string
    description: string
    dueDate?: string | null
    sendToParents?: boolean
    notifyWhatsapp?: boolean
    classIds?: string[]
    // Feed da escola (OpcoesDeInteracao em src/lib/feed/tipos.ts)
    permiteReacoes?: boolean
    pedePresenca?: boolean
    prazoDaPresenca?: string | null
  }) {
    const { title, description, dueDate, sendToParents = false, notifyWhatsapp = false, classIds } = data
    // Os registros do envio levam as mesmas opções; reações e presença ficam no de menor id
    const opcoes = opcoesParaGravar(data)
    if ("erro" in opcoes) throw new ApiError(400, opcoes.erro)
    const dataDoEvento = dataOuNulo(dueDate)

    const school = await prisma.school.findUnique({
      where: { id: schoolId },
      select: { name: true },
    })

    // Resolver turmas: se classIds fornecido, usar essas; senão, todas as turmas ativas da escola
    let targetClassIds: string[]
    if (classIds && classIds.length > 0) {
      targetClassIds = classIds
    } else {
      const allClasses = await prisma.class.findMany({
        where: { schoolId },
        select: { id: true },
      })
      targetClassIds = allClasses.map((c) => c.id)
    }

    if (targetClassIds.length === 0) {
      throw new ApiError(422, "Nenhuma turma encontrada na escola")
    }

    const now = new Date()
    const createdActivities: { id: string; classId: string }[] = []
    // Um registro por turma, todos do mesmo envio: as telas mostram o evento uma vez só
    const groupId = targetClassIds.length > 1 ? randomUUID() : null
    // Quem tem filhos em mais de uma turma recebe um WhatsApp só por evento
    // Cada celular recebe um WhatsApp por evento, mesmo com filhos em várias turmas
    const celularesAvisados = new Set<string>()
    const implantada = await escolaImplantada(schoolId)

    for (const classId of targetClassIds) {
      // Resolver pais da turma
      let recipientUserIds: string[] = []
      const recipientPhoneMap = new Map<string, string | null>()

      if (sendToParents) {
        const students = await prisma.student.findMany({
          where: { classId, schoolId, status: "ACTIVE" },
          include: {
            studentParents: {
              include: {
                parent: {
                  include: {
                    user: { select: { id: true, phone: true } },
                  },
                },
              },
            },
          },
        })

        const parentIds = new Set<string>()
        for (const s of students) {
          for (const sp of s.studentParents) {
            parentIds.add(sp.parent.user.id)
            recipientPhoneMap.set(sp.parent.user.id, sp.parent.user.phone ?? null)
          }
        }
        recipientUserIds = Array.from(parentIds)
      }

      const whatsappRecipientIds =
        sendToParents && notifyWhatsapp && implantada
          ? recipientsWithPhone(recipientUserIds, recipientPhoneMap, celularesAvisados)
          : []

      const result = await prisma.$transaction(async (tx) => {
        const activity = await tx.activity.create({
          data: {
            schoolId,
            teacherId: null,
            classId,
            groupId,
            title: title.trim(),
            description: description.trim(),
            type: "EVENT" as ActivityType,
            dueDate: dataDoEvento,
            sendToParents,
            notifyWhatsapp: sendToParents && notifyWhatsapp,
            aiGenerated: false,
            ...opcoes,
            publishedAt: sendToParents ? now : null,
          },
        })

        if (sendToParents && recipientUserIds.length > 0) {
          await tx.activityRecipient.createMany({
            data: recipientUserIds.map((uid) => ({
              activityId: activity.id,
              userId: uid,
              provider: "PLATFORM" as const,
              status: "SENT" as const,
            })),
            skipDuplicates: true,
          })

          if (whatsappRecipientIds.length > 0) {
            await tx.activityRecipient.createMany({
              data: whatsappRecipientIds.map((uid) => ({
                activityId: activity.id,
                userId: uid,
                provider: "WHATSAPP" as const,
                status: "PENDING" as const,
              })),
              skipDuplicates: true,
            })
          }
        }

        return activity
      })

      createdActivities.push({ id: result.id, classId })

      // SQS (best-effort)
      if (whatsappRecipientIds.length > 0) {
        const queueUrl = process.env.SQS_WHATSAPP_QUEUE_URL
        if (queueUrl) {
          const jobs: WhatsappJob[] = whatsappRecipientIds.map((recipientUserId) => ({
            version: 1,
            type: "WHATSAPP_ACTIVITY",
            announcementId: result.id,
            schoolId,
            schoolName: school?.name ?? null,
            createdById: userId,
            recipientUserId,
            recipientPhone: recipientPhoneMap.get(recipientUserId) ?? null,
            audienceType: "CLASS",
            classId,
            studentId: null,
            category: "EVENT",
            title: title.trim(),
            content: description.trim(),
            allowReplies: false,
            notifyViaWhatsapp: true as const,
            createdAt: new Date().toISOString(),
          }))

          try {
            await sendWhatsappJobsBatch(queueUrl, jobs)
          } catch (err) {
            console.error(`[SQS] Falha ao publicar jobs. classId=${classId}`, err)
          }
        }
      }
    }

    return {
      createdCount: createdActivities.length,
      activities: createdActivities,
    }
  },

  async listForSchool(schoolId: string, filters?: { startDate?: string; endDate?: string }) {
    const dateFilter = filters?.startDate && filters?.endDate
      ? { dueDate: { gte: new Date(filters.startDate), lte: new Date(filters.endDate), not: null } }
      : {}

    const activities = await prisma.activity.findMany({
      where: { schoolId, ...dateFilter },
      include: {
        teacher: { include: { user: { select: { name: true } } } },
        class: { select: { id: true, name: true, grade: true } },
        subject: { select: { id: true, name: true } },
        recipients: {
          where: { provider: "PLATFORM" },
          select: { userId: true, readAt: true },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    // Evento para várias turmas aparece uma vez, com as turmas juntas
    return agruparPorEnvio(activities).map((envio) => {
      const a = envio[0]
      const classes = turmasDoEnvio(envio)

      return {
        id: a.id,
        title: a.title,
        description: a.description,
        type: a.type,
        dueDate: a.dueDate,
        maxScore: a.maxScore,
        sendToParents: a.sendToParents,
        notifyWhatsapp: a.notifyWhatsapp,
        aiGenerated: a.aiGenerated,
        publishedAt: a.publishedAt,
        createdAt: a.createdAt,
        class: classes[0] ?? a.class,
        classes,
        subject: a.subject,
        teacherName: a.teacher?.user?.name ?? "Secretaria",
        ...leiturasDoEnvio(envio.flatMap((registro) => registro.recipients)),
      }
    })
  },

  async listForTeacher(schoolId: string, teacherId: string, filters?: { startDate?: string; endDate?: string }) {
    const dateFilter = filters?.startDate && filters?.endDate
      ? { dueDate: { gte: new Date(filters.startDate), lte: new Date(filters.endDate), not: null } }
      : {}

    // O que o professor criou e os eventos da secretaria para as turmas dele (lições de outros
    // professores ficam de fora)
    const turmasDoProfessor = await prisma.classTeacher.findMany({
      where: { teacherId, schoolId },
      select: { classId: true },
    })
    const classIds = turmasDoProfessor.map((t) => t.classId)

    const activities = await prisma.activity.findMany({
      where: {
        schoolId,
        ...dateFilter,
        OR: [{ teacherId }, { teacherId: null, type: "EVENT", classId: { in: classIds } }],
      },
      include: {
        class: { select: { id: true, name: true, grade: true } },
        subject: { select: { id: true, name: true } },
        recipients: {
          where: { provider: "PLATFORM" },
          select: { userId: true, readAt: true },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    return agruparPorEnvio(activities).map((envio) => {
      const a = envio[0]
      const classes = turmasDoEnvio(envio)

      return {
        id: a.id,
        title: a.title,
        description: a.description,
        type: a.type,
        dueDate: a.dueDate,
        maxScore: a.maxScore,
        sendToParents: a.sendToParents,
        notifyWhatsapp: a.notifyWhatsapp,
        aiGenerated: a.aiGenerated,
        publishedAt: a.publishedAt,
        createdAt: a.createdAt,
        class: classes[0] ?? a.class,
        classes,
        subject: a.subject,
        // Só os eventos da secretaria levam autor: o resto é do próprio professor
        teacherName: a.teacherId ? undefined : "Secretaria",
        ...leiturasDoEnvio(envio.flatMap((registro) => registro.recipients)),
      }
    })
  },

  async getById(schoolId: string, id: string) {
    const activity = await prisma.activity.findFirst({
      where: { id, schoolId },
      include: {
        teacher: {
          include: { user: { select: { id: true, name: true } } },
        },
        class: { select: { id: true, name: true, grade: true } },
        subject: { select: { id: true, name: true } },
      },
    })

    if (!activity) {
      throw new ApiError(404, "Atividade não encontrada")
    }

    // Evento para várias turmas: o detalhe mostra todas as turmas e cada responsável uma vez
    const envio = await prisma.activity.findMany({
      where: activity.groupId ? { schoolId, groupId: activity.groupId } : { id: activity.id },
      select: {
        class: { select: { id: true, name: true, grade: true } },
        recipients: {
          where: { provider: "PLATFORM" },
          include: {
            user: { select: { id: true, name: true, role: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    })

    const porResponsavel = new Map<string, (typeof envio)[number]["recipients"][number]>()
    for (const r of envio.flatMap((registro) => registro.recipients)) {
      const anterior = porResponsavel.get(r.userId)
      if (!anterior || (!anterior.readAt && r.readAt)) porResponsavel.set(r.userId, r)
    }
    const classes = turmasDoEnvio(envio)

    return {
      id: activity.id,
      title: activity.title,
      description: activity.description,
      type: activity.type,
      dueDate: activity.dueDate,
      maxScore: activity.maxScore,
      sendToParents: activity.sendToParents,
      notifyWhatsapp: activity.notifyWhatsapp,
      aiGenerated: activity.aiGenerated,
      publishedAt: activity.publishedAt,
      createdAt: activity.createdAt,
      teacher: activity.teacher?.user
        ? { id: activity.teacher.user.id, name: activity.teacher.user.name }
        : null,
      class: classes[0] ?? activity.class,
      classes,
      subject: activity.subject,
      recipients: [...porResponsavel.values()].map((r) => ({
        id: r.id,
        user: r.user,
        status: r.status,
        readAt: r.readAt,
      })),
    }
  },

  async listForParent(schoolId: string, parentUserId: string, filters?: { startDate?: string; endDate?: string }) {
    // Buscar filhos do pai
    const parent = await prisma.parent.findFirst({
      where: { userId: parentUserId, schoolId },
      include: {
        studentParents: {
          include: {
            student: { select: { classId: true, user: { select: { name: true } } } },
          },
          orderBy: { student: { user: { name: "asc" } } },
        },
      },
    })

    if (!parent) {
      return []
    }

    // Quem tem mais de um filho precisa saber de qual deles é cada item (item 18 do QA)
    const filhosPorTurma = new Map<string, string[]>()
    for (const { student } of parent.studentParents) {
      if (!student.classId) continue
      const primeiroNome = student.user.name.split(" ")[0]
      filhosPorTurma.set(student.classId, [...(filhosPorTurma.get(student.classId) ?? []), primeiroNome])
    }

    const classIds = parent.studentParents
      .map((sp) => sp.student.classId)
      .filter((id): id is string => id !== null)

    if (classIds.length === 0) {
      return []
    }

    // Buscar todas as atividades das turmas dos filhos
    // sendToParents controla apenas notificação, não visibilidade
    const dateFilter = filters?.startDate && filters?.endDate
      ? { dueDate: { gte: new Date(filters.startDate), lte: new Date(filters.endDate), not: null } }
      : {}

    const activities = await prisma.activity.findMany({
      where: {
        schoolId,
        classId: { in: classIds },
        ...dateFilter,
      },
      include: {
        teacher: {
          include: { user: { select: { name: true } } },
        },
        class: { select: { id: true, name: true, grade: true } },
        subject: { select: { id: true, name: true } },
        recipients: {
          where: { userId: parentUserId, provider: "PLATFORM" },
          select: { readAt: true, status: true },
          take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
    })

    // Filhos em mais de uma turma do mesmo evento: o evento aparece uma vez, para todos eles
    return agruparPorEnvio(activities).map((envio) => {
      const a = envio[0]
      const classes = turmasDoEnvio(envio)
      const readAt = primeiraLeitura(envio.map((registro) => registro.recipients[0]?.readAt))
      const studentNames = [...new Set(envio.flatMap((registro) => filhosPorTurma.get(registro.classId) ?? []))]

      return {
        id: a.id,
        title: a.title,
        description: a.description,
        type: a.type,
        dueDate: a.dueDate,
        publishedAt: a.publishedAt,
        createdAt: a.createdAt,
        teacherName: a.teacher?.user?.name ?? "Secretaria",
        class: classes[0] ?? a.class,
        classes,
        subject: a.subject,
        readAt,
        unread: !readAt,
        studentNames,
      }
    })
  },

  async markRead(activityId: string, userId: string) {
    // Evento para várias turmas: abrir uma vez marca como lido em todos os registros do envio
    const activity = await prisma.activity.findUnique({ where: { id: activityId }, select: { groupId: true } })
    const doEnvio = activity?.groupId ? { activity: { groupId: activity.groupId } } : { activityId }

    const updated = await prisma.activityRecipient.updateMany({
      where: { ...doEnvio, userId, provider: "PLATFORM", readAt: null },
      data: { readAt: new Date(), status: "READ" },
    })

    if (updated.count === 0) {
      const exists = await prisma.activityRecipient.findFirst({
        where: { activityId, userId },
      })
      if (!exists) {
        throw new ApiError(403, "Você não é destinatário desta atividade")
      }
      return { message: "Atividade já marcada como lida" }
    }

    return { message: "Atividade marcada como lida" }
  },
}
