// Dados dos painéis de cada papel (itens 5, 6, 10 e 12 do QA: os painéis eram fixos).
import type { ActivityType, AnnouncementAudienceType, Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { getTeacherClassIds } from "@/lib/queries/classes"
import { agruparPorEnvio, nomeDasTurmas, turmasDoEnvio } from "@/lib/activities/envio"

const FUSO = "America/Sao_Paulo"

/** Meia-noite de hoje no horário de Brasília (sem horário de verão desde 2019). */
export function inicioDeHoje(agora = new Date()): Date {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora)
  return new Date(`${dia}T00:00:00-03:00`)
}

export interface ProximaAtividade {
  id: string
  title: string
  type: ActivityType
  dueDate: Date
  className: string
}

export interface ComunicadoResumo {
  id: string
  title: string
  createdAt: Date
  audienceType: AnnouncementAudienceType
  className: string | null
  studentName: string | null
  exigeConfirmacao: boolean
  total: number
  lidos: number
  confirmados: number
}

async function proximasAtividades(where: Prisma.ActivityWhereInput, limite = 5): Promise<ProximaAtividade[]> {
  // Evento para várias turmas tem um registro por turma: busca a mais e junta antes de cortar
  const atividades = await prisma.activity.findMany({
    where: { ...where, dueDate: { gte: inicioDeHoje() } },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    take: limite * 10,
    select: {
      id: true,
      title: true,
      type: true,
      dueDate: true,
      groupId: true,
      class: { select: { id: true, name: true, grade: true } },
    },
  })
  return agruparPorEnvio(atividades)
    .slice(0, limite)
    .map((envio) => {
      const a = envio[0]
      return { id: a.id, title: a.title, type: a.type, dueDate: a.dueDate!, className: nomeDasTurmas(turmasDoEnvio(envio)) }
    })
}

async function comunicadosRecentes(where: Prisma.AnnouncementWhereInput, limite = 5): Promise<ComunicadoResumo[]> {
  const comunicados = await prisma.announcement.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limite,
    select: {
      id: true,
      title: true,
      createdAt: true,
      audienceType: true,
      requiresConfirmation: true,
      class: { select: { name: true } },
      student: { select: { user: { select: { name: true } } } },
      // Só a linha da plataforma: com WhatsApp ligado o mesmo responsável também tem a linha WHATSAPP
      recipients: { where: { provider: "PLATFORM" }, select: { readAt: true, confirmedAt: true } },
    },
  })
  return comunicados.map((c) => ({
    id: c.id,
    title: c.title,
    createdAt: c.createdAt,
    audienceType: c.audienceType,
    className: c.class?.name ?? null,
    studentName: c.student?.user.name ?? null,
    exigeConfirmacao: c.requiresConfirmation,
    total: c.recipients.length,
    lidos: c.recipients.filter((r) => r.readAt).length,
    confirmados: c.recipients.filter((r) => r.confirmedAt).length,
  }))
}

// ---------------------------------------------------------------- secretaria

export async function getPainelDaSecretaria(schoolId: string) {
  const [turmas, alunos, responsaveis, professores, responsaveisPendentes, professoresPendentes, comunicados, atividades] =
    await Promise.all([
      prisma.class.count({ where: { schoolId } }),
      prisma.student.count({ where: { schoolId, status: "ACTIVE" } }),
      prisma.parent.count({ where: { schoolId } }),
      prisma.teacher.count({ where: { schoolId, status: "ACTIVE" } }),
      prisma.user.count({ where: { schoolId, role: "PARENT", isActive: false } }),
      prisma.user.count({ where: { schoolId, role: "TEACHER", isActive: false } }),
      comunicadosRecentes({ schoolId }),
      proximasAtividades({ schoolId }),
    ])

  return {
    totais: { turmas, alunos, responsaveis, professores },
    pendentes: { responsaveis: responsaveisPendentes, professores: professoresPendentes },
    comunicados,
    atividades,
  }
}

// ---------------------------------------------------------------- professora

export async function getPainelDaProfessora(schoolId: string, userId: string) {
  const classIds = await getTeacherClassIds(schoolId, userId)

  const [turmas, comunicados, atividades] = await Promise.all([
    prisma.class.findMany({
      where: { schoolId, id: { in: classIds } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        grade: true,
        _count: { select: { students: { where: { status: "ACTIVE" } } } },
      },
    }),
    comunicadosRecentes({ schoolId, createdById: userId }),
    proximasAtividades({ schoolId, classId: { in: classIds } }),
  ])

  return {
    turmas: turmas.map((t) => ({ id: t.id, name: t.name, grade: t.grade, alunos: t._count.students })),
    totalDeAlunos: turmas.reduce((soma, t) => soma + t._count.students, 0),
    comunicados,
    atividades,
  }
}

// ---------------------------------------------------------------- responsável

async function filhosDoResponsavel(schoolId: string, userId: string) {
  const parent = await prisma.parent.findFirst({
    where: { userId, schoolId },
    select: {
      studentParents: {
        orderBy: { student: { user: { name: "asc" } } },
        select: {
          kinship: true,
          student: {
            select: {
              id: true,
              dateOfBirth: true,
              user: { select: { name: true } },
              class: {
                select: {
                  id: true,
                  name: true,
                  grade: true,
                  classTeachers: {
                    select: {
                      teacher: { select: { user: { select: { name: true } } } },
                      subject: { select: { name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  })
  return parent?.studentParents ?? []
}

export async function getPainelDoResponsavel(schoolId: string, userId: string) {
  const vinculos = await filhosDoResponsavel(schoolId, userId)
  const classIds = vinculos.map((v) => v.student.class?.id).filter((id): id is string => Boolean(id))

  const [atividades, comunicados, comunicadosNaoLidos] = await Promise.all([
    classIds.length
      ? prisma.activity.findMany({
          where: { schoolId, classId: { in: classIds }, dueDate: { gte: inicioDeHoje() } },
          orderBy: { dueDate: "asc" },
          select: { id: true, title: true, type: true, dueDate: true, classId: true },
        })
      : Promise.resolve([]),
    prisma.announcementRecipient.findMany({
      where: { userId, provider: "PLATFORM", announcement: { schoolId } },
      orderBy: { announcement: { createdAt: "desc" } },
      take: 5,
      select: {
        readAt: true,
        confirmedAt: true,
        announcement: { select: { id: true, title: true, createdAt: true, requiresConfirmation: true } },
      },
    }),
    prisma.announcementRecipient.count({
      where: { userId, provider: "PLATFORM", readAt: null, announcement: { schoolId } },
    }),
  ])

  const filhos = vinculos.map(({ student }) => {
    const daTurma = atividades.filter((a) => student.class && a.classId === student.class.id)
    const evento = daTurma.find((a) => a.type === "EVENT")
    return {
      id: student.id,
      nome: student.user.name,
      turma: student.class?.name ?? null,
      licoesAEntregar: daTurma.filter((a) => a.type === "HOMEWORK").length,
      proximoEvento: evento ? { title: evento.title, dueDate: evento.dueDate! } : null,
    }
  })

  return {
    filhos,
    comunicadosNaoLidos,
    comunicados: comunicados.map((r) => ({
      id: r.announcement.id,
      title: r.announcement.title,
      createdAt: r.announcement.createdAt,
      lido: Boolean(r.readAt),
      confirmacaoPendente: r.announcement.requiresConfirmation && !r.confirmedAt,
    })),
  }
}

export async function getFilhosDoResponsavel(schoolId: string, userId: string) {
  const vinculos = await filhosDoResponsavel(schoolId, userId)
  return vinculos.map(({ kinship, student }) => ({
    id: student.id,
    nome: student.user.name,
    parentesco: kinship,
    dataDeNascimento: student.dateOfBirth,
    turma: student.class ? { name: student.class.name, grade: student.class.grade } : null,
    professores: (student.class?.classTeachers ?? []).map((ct) => ({
      nome: ct.teacher.user?.name ?? "Professor sem conta",
      disciplina: ct.subject?.name ?? null,
    })),
  }))
}

// ---------------------------------------------------------------- plataforma (admin)

export async function getPainelDaPlataforma() {
  const seteDiasAtras = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const [escolas, comunicados, atividades, responsaveisAtivos] = await Promise.all([
    prisma.school.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        city: true,
        state: true,
        _count: { select: { students: true, teachers: true, classes: true } },
      },
    }),
    prisma.announcement.groupBy({ by: ["schoolId"], where: { createdAt: { gte: seteDiasAtras } }, _count: { _all: true } }),
    prisma.activity.groupBy({ by: ["schoolId"], where: { createdAt: { gte: seteDiasAtras } }, _count: { _all: true } }),
    prisma.user.groupBy({ by: ["schoolId"], where: { role: "PARENT", isActive: true }, _count: { _all: true } }),
  ])

  const porEscola = (linhas: { schoolId: string; _count: { _all: number } }[], id: string) =>
    linhas.find((l) => l.schoolId === id)?._count._all ?? 0

  const lista = escolas.map((e) => ({
    id: e.id,
    name: e.name,
    city: e.city,
    state: e.state,
    alunos: e._count.students,
    professores: e._count.teachers,
    turmas: e._count.classes,
    responsaveisAtivos: porEscola(responsaveisAtivos, e.id),
    comunicados7d: porEscola(comunicados, e.id),
    atividades7d: porEscola(atividades, e.id),
  }))

  return {
    escolas: lista,
    totais: {
      escolas: lista.length,
      alunos: lista.reduce((s, e) => s + e.alunos, 0),
      professores: lista.reduce((s, e) => s + e.professores, 0),
      turmas: lista.reduce((s, e) => s + e.turmas, 0),
    },
  }
}
