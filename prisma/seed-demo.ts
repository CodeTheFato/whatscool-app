/**
 * Seed de demonstração — dados fictícios para ver o app funcionando localmente.
 *
 * Roda depois do seed principal (que cria a escola "seed-school-1" e o admin):
 *   DATABASE_URL=<banco local> npx tsx prisma/seed.ts
 *   DATABASE_URL=<banco local> npx tsx prisma/seed-demo.ts
 *
 * Num banco remoto (o Supabase de testes), as contas precisam de uma senha própria, porque
 * a senha local (demo123) e os e-mails estão neste repositório público:
 *   SEED_DEMO_PASSWORD=<senha com 12 ou mais caracteres> npx tsx prisma/seed-demo.ts
 *
 * Telefones ficam nulos de propósito, para nenhum envio de WhatsApp sair com esses dados.
 */
import "dotenv/config"
import { randomUUID } from "node:crypto"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient, type ClassTeacherRole } from "@prisma/client"
import bcrypt from "bcryptjs"

const connectionString = `${process.env.DATABASE_URL}`
const BANCO_LOCAL = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(connectionString)
const SENHA_REMOTA = process.env.SEED_DEMO_PASSWORD
if (!BANCO_LOCAL && (!SENHA_REMOTA || SENHA_REMOTA.length < 12 || SENHA_REMOTA === "demo123")) {
  console.error(
    "❌ Banco remoto: defina SEED_DEMO_PASSWORD com pelo menos 12 caracteres. A senha local (demo123) é pública.",
  )
  process.exit(1)
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

const SCHOOL_ID = "seed-school-1"
const DEMO_PASSWORD = BANCO_LOCAL ? "demo123" : (SENHA_REMOTA as string)

const noDia = (d: number, hour: number) => {
  const date = new Date()
  date.setDate(date.getDate() + d)
  date.setHours(hour, 0, 0, 0)
  return date
}
// Passado de verdade: "hoje às 12h" rodado de madrugada (no CI o fuso é UTC) cairia no futuro e o
// post ficaria acima dos publicados depois, no topo do feed. Se o último horário de hoje usado aqui
// (12h) ainda não passou, todo o passado recua um dia: a ordem entre os itens continua a mesma.
const RECUO = noDia(0, 12).getTime() > Date.now() - 60_000 ? 1 : 0
const daysAgo = (d: number, hour = 9) => {
  const date = noDia(-d - RECUO, hour)
  return date.getTime() > Date.now() ? noDia(-d - RECUO - 1, hour) : date
}
const daysAhead = (d: number, hour = 9) => noDia(d, hour)

async function main() {
  const school = await prisma.school.findUnique({ where: { id: SCHOOL_ID } })
  if (!school) throw new Error("Rode o seed principal antes (prisma/seed.ts).")

  const already = await prisma.user.findFirst({
    where: { schoolId: SCHOOL_ID, email: "secretaria@demo.whatschool.com" },
  })
  if (already) {
    console.log("ℹ️  Dados de demonstração já existem.")
    await semearFeed()
    return
  }

  console.log("🌱 Criando dados de demonstração...")
  const password = await bcrypt.hash(DEMO_PASSWORD, 10)

  await prisma.school.update({
    where: { id: SCHOOL_ID },
    // A demonstração já começa com a implantação concluída
    data: { name: "Escola Modelo Ipê", studentCount: "100-200", schoolType: "Particular", onboardedAt: school.onboardedAt ?? new Date() },
  })

  const year = await prisma.academicYear.upsert({
    where: { schoolId_year: { schoolId: SCHOOL_ID, year: new Date().getFullYear() } },
    update: { isCurrent: true },
    create: { schoolId: SCHOOL_ID, year: new Date().getFullYear(), isCurrent: true },
  })

  // ==================== DISCIPLINAS ====================
  const subjectNames: [string, number][] = [
    ["Português", 5],
    ["Matemática", 5],
    ["Ciências", 3],
    ["História", 2],
    ["Inglês", 2],
    ["Artes", 2],
  ]
  const subjects: Record<string, string> = {}
  for (const [name, workload] of subjectNames) {
    const s = await prisma.subject.upsert({
      where: { schoolId_name: { schoolId: SCHOOL_ID, name } },
      update: {},
      create: { schoolId: SCHOOL_ID, name, workload },
    })
    subjects[name] = s.id
  }

  // ==================== TURMAS ====================
  const mkClass = (name: string, grade: string, shift: "MORNING" | "AFTERNOON") =>
    prisma.class.create({
      data: { schoolId: SCHOOL_ID, academicYearId: year.id, name, grade, shift, maxStudents: 25 },
    })
  const infantil = await mkClass("Infantil 5", "Educação Infantil", "MORNING")
  const primeiroA = await mkClass("1º ano A", "1º ano do Fundamental", "MORNING")
  const segundoB = await mkClass("2º ano B", "2º ano do Fundamental", "AFTERNOON")

  // ==================== EQUIPE ====================
  const secretary = await prisma.user.create({
    data: {
      schoolId: SCHOOL_ID,
      name: "Ana Souza",
      email: "secretaria@demo.whatschool.com",
      password,
      role: "SECRETARY",
    },
  })

  const mkTeacher = async (name: string, email: string, reg: string, specialization: string) => {
    const user = await prisma.user.create({
      data: { schoolId: SCHOOL_ID, name, email, password, role: "TEACHER" },
    })
    return prisma.teacher.create({
      data: { schoolId: SCHOOL_ID, userId: user.id, registrationId: reg, specialization },
      include: { user: true },
    })
  }
  const carla = await mkTeacher("Carla Mendes", "professora@demo.whatschool.com", "PROF-001", "Pedagogia")
  const rafael = await mkTeacher("Rafael Lima", "rafael@demo.whatschool.com", "PROF-002", "Matemática")
  const juliana = await mkTeacher("Juliana Rocha", "juliana@demo.whatschool.com", "PROF-003", "Ciências Biológicas")

  const links: [string, string, string | null, ClassTeacherRole][] = [
    [infantil.id, carla.id, null, "MAIN"],
    [primeiroA.id, carla.id, subjects["Português"], "MAIN"],
    [primeiroA.id, rafael.id, subjects["Matemática"], "SUBJECT"],
    [segundoB.id, juliana.id, subjects["Ciências"], "MAIN"],
    [segundoB.id, rafael.id, subjects["Matemática"], "SUBJECT"],
  ]
  for (const [classId, teacherId, subjectId, role] of links) {
    await prisma.classTeacher.create({ data: { schoolId: SCHOOL_ID, classId, teacherId, subjectId, role } })
  }

  // ==================== ALUNOS E RESPONSÁVEIS ====================
  const parentsByEmail: Record<string, string> = {} // email -> parent.id
  const parentUserByEmail: Record<string, string> = {} // email -> user.id

  const getParent = async (name: string, email: string) => {
    if (parentsByEmail[email]) return parentsByEmail[email]
    const user = await prisma.user.create({
      data: { schoolId: SCHOOL_ID, name, email, password, role: "PARENT" },
    })
    const parent = await prisma.parent.create({ data: { schoolId: SCHOOL_ID, userId: user.id } })
    parentsByEmail[email] = parent.id
    parentUserByEmail[email] = user.id
    return parent.id
  }

  type Guardian = { name: string; email: string; kinship: string }
  const mkStudent = async (name: string, classId: string, birth: string, guardians: Guardian[]) => {
    const user = await prisma.user.create({
      data: { schoolId: SCHOOL_ID, name, password: "", role: "STUDENT", isActive: false },
    })
    const student = await prisma.student.create({
      data: { schoolId: SCHOOL_ID, userId: user.id, classId, dateOfBirth: new Date(birth) },
    })
    for (const [i, g] of guardians.entries()) {
      const parentId = await getParent(g.name, g.email)
      await prisma.studentParent.create({
        data: {
          studentId: student.id,
          parentId,
          kinship: g.kinship,
          isPrimary: i === 0,
          canPickup: true,
          isEmergency: i === 0,
        },
      })
    }
    return student
  }

  const marcos: Guardian = { name: "Marcos Oliveira", email: "pai@demo.whatschool.com", kinship: "Pai" }
  const renata: Guardian = { name: "Renata Oliveira", email: "renata@demo.whatschool.com", kinship: "Mãe" }

  await mkStudent("Lucas Oliveira", primeiroA.id, "2019-04-12", [marcos, renata])
  await mkStudent("Sofia Oliveira", segundoB.id, "2018-02-03", [marcos, renata])
  await mkStudent("Pedro Santos", primeiroA.id, "2019-07-21", [
    { name: "Fernanda Santos", email: "fernanda@demo.whatschool.com", kinship: "Mãe" },
  ])
  await mkStudent("Laura Costa", primeiroA.id, "2019-01-30", [
    { name: "Bruno Costa", email: "bruno@demo.whatschool.com", kinship: "Pai" },
    { name: "Camila Costa", email: "camila@demo.whatschool.com", kinship: "Mãe" },
  ])
  const gabriel = await mkStudent("Gabriel Almeida", segundoB.id, "2018-09-15", [
    { name: "Patrícia Almeida", email: "patricia@demo.whatschool.com", kinship: "Mãe" },
  ])
  await mkStudent("Helena Ribeiro", segundoB.id, "2018-11-02", [
    { name: "Tiago Ribeiro", email: "tiago@demo.whatschool.com", kinship: "Pai" },
  ])
  await mkStudent("Davi Martins", infantil.id, "2021-05-10", [
    { name: "Aline Martins", email: "aline@demo.whatschool.com", kinship: "Mãe" },
  ])
  await mkStudent("Alice Ferreira", infantil.id, "2021-08-22", [
    { name: "Rodrigo Ferreira", email: "rodrigo@demo.whatschool.com", kinship: "Pai" },
    { name: "Juliana Ferreira", email: "jferreira@demo.whatschool.com", kinship: "Mãe" },
  ])

  // ==================== COMUNICADOS ====================
  const parentsOfClass = async (classId: string) => {
    const sps = await prisma.studentParent.findMany({
      where: { student: { classId, status: "ACTIVE" } },
      select: { parent: { select: { userId: true } } },
    })
    return [...new Set(sps.map((sp) => sp.parent.userId))]
  }
  const parentsOfStudent = async (studentId: string) => {
    const sps = await prisma.studentParent.findMany({
      where: { studentId },
      select: { parent: { select: { userId: true } } },
    })
    return sps.map((sp) => sp.parent.userId)
  }
  const allParents = Object.values(parentUserByEmail)

  type AnnouncementInput = {
    createdById: string
    category: "COMUNICADOS" | "BOLETOS" | "ATRASO_BOLETOS" | "AVISOS"
    audienceType: "ALL_SCHOOL" | "CLASS" | "STUDENT"
    classId?: string
    studentId?: string
    title: string
    content: string
    publishedAt: Date
    requiresConfirmation?: boolean
    allowReplies?: boolean
    recipients: string[]
    readRatio: number // fração dos destinatários que já leram
  }
  const mkAnnouncement = async (a: AnnouncementInput) => {
    const created = await prisma.announcement.create({
      data: {
        schoolId: SCHOOL_ID,
        createdById: a.createdById,
        category: a.category,
        audienceType: a.audienceType,
        classId: a.classId ?? null,
        studentId: a.studentId ?? null,
        title: a.title,
        content: a.content,
        allowReplies: a.allowReplies ?? true,
        requiresConfirmation: a.requiresConfirmation ?? false,
        notifyViaWhatsapp: false,
        publishedAt: a.publishedAt,
        createdAt: a.publishedAt,
      },
    })
    const readCount = Math.round(a.recipients.length * a.readRatio)
    await prisma.announcementRecipient.createMany({
      data: a.recipients.map((userId, i) => {
        const read = i < readCount
        const readAt = read ? new Date(a.publishedAt.getTime() + (i + 1) * 3_600_000) : null
        const confirmed = read && a.requiresConfirmation && i % 2 === 0
        return {
          announcementId: created.id,
          userId,
          provider: "PLATFORM" as const,
          status: confirmed ? ("CONFIRMED" as const) : read ? ("READ" as const) : ("SENT" as const),
          sentAt: a.publishedAt,
          readAt,
          confirmedAt: confirmed ? readAt : null,
        }
      }),
    })
    return created
  }

  // Marcos (pai demo) fica por último na ordem para alguns comunicados aparecerem como não lidos para ele
  const marcosUserId = parentUserByEmail[marcos.email]
  const lastMarcos = (ids: string[]) => [...ids.filter((id) => id !== marcosUserId), ...ids.filter((id) => id === marcosUserId)]

  await mkAnnouncement({
    createdById: secretary.id,
    category: "COMUNICADOS",
    audienceType: "ALL_SCHOOL",
    title: "Recesso de fim de ano",
    content:
      "Queridas famílias,\n\nInformamos que o recesso escolar será de 20/12 a 25/01. As aulas do próximo ano letivo começam em 02/02.\n\nA secretaria funcionará em horário reduzido (8h às 12h) durante o recesso.\n\nPor favor, confirmem a leitura deste comunicado.",
    publishedAt: daysAgo(1, 10),
    requiresConfirmation: true,
    allowReplies: false,
    recipients: lastMarcos(allParents),
    readRatio: 0.6,
  })

  const passeio = await mkAnnouncement({
    createdById: carla.user!.id,
    category: "AVISOS",
    audienceType: "CLASS",
    classId: primeiroA.id,
    title: "Passeio ao Zoológico — 1º ano A",
    content:
      "Olá, famílias do 1º ano A!\n\nNo dia 12/12 faremos um passeio ao Zoológico. Saída às 8h e retorno às 12h.\n\nEnviem lanche, garrafinha de água e boné. A autorização assinada deve ser entregue até 10/12.",
    publishedAt: daysAgo(3, 14),
    recipients: await parentsOfClass(primeiroA.id),
    readRatio: 1,
  })

  await mkAnnouncement({
    createdById: secretary.id,
    category: "BOLETOS",
    audienceType: "ALL_SCHOOL",
    title: "Boleto de dezembro disponível",
    content:
      "O boleto da mensalidade de dezembro já está disponível. Vencimento: dia 10.\n\nEm caso de dúvidas, fale com a secretaria por aqui mesmo.",
    publishedAt: daysAgo(5, 9),
    recipients: allParents,
    readRatio: 0.85,
  })

  await mkAnnouncement({
    createdById: secretary.id,
    category: "ATRASO_BOLETOS",
    audienceType: "STUDENT",
    studentId: gabriel.id,
    title: "Mensalidade de novembro em aberto",
    content:
      "Olá! Identificamos que a mensalidade de novembro do Gabriel ainda está em aberto. Se já pagou, desconsidere esta mensagem. Precisando de uma nova data, é só responder.",
    publishedAt: daysAgo(2, 11),
    recipients: await parentsOfStudent(gabriel.id),
    readRatio: 0,
  })

  await mkAnnouncement({
    createdById: juliana.user!.id,
    category: "COMUNICADOS",
    audienceType: "CLASS",
    classId: segundoB.id,
    title: "Reunião de pais — 2º ano B",
    content:
      "Convidamos as famílias do 2º ano B para a reunião de encerramento do semestre, no dia 15/12, às 18h30, na sala 4.\n\nVamos apresentar os projetos da turma e conversar sobre o próximo ano.",
    publishedAt: daysAgo(7, 16),
    requiresConfirmation: true,
    recipients: await parentsOfClass(segundoB.id),
    readRatio: 0.75,
  })

  // ==================== CONVERSAS ====================
  const mkConversation = async (opts: {
    announcementId?: string
    subject?: string
    parentUserId: string
    staffUserId: string
    status?: "OPEN" | "CLOSED"
    messages: { from: "parent" | "staff"; body: string; at: Date }[]
    staffReadAll: boolean
  }) => {
    const lastAt = opts.messages.at(-1)!.at
    const conv = await prisma.conversation.create({
      data: {
        schoolId: SCHOOL_ID,
        announcementId: opts.announcementId ?? null,
        subject: opts.subject ?? null,
        parentUserId: opts.parentUserId,
        status: opts.status ?? "OPEN",
        createdAt: opts.messages[0].at,
        updatedAt: lastAt,
      },
    })
    await prisma.conversationParticipant.createMany({
      data: [
        { conversationId: conv.id, userId: opts.parentUserId, lastReadAt: lastAt },
        {
          conversationId: conv.id,
          userId: opts.staffUserId,
          lastReadAt: opts.staffReadAll ? lastAt : opts.messages[0].at,
        },
      ],
    })
    for (const m of opts.messages) {
      await prisma.conversationMessage.create({
        data: {
          conversationId: conv.id,
          senderId: m.from === "parent" ? opts.parentUserId : opts.staffUserId,
          body: m.body,
          createdAt: m.at,
        },
      })
    }
  }

  await mkConversation({
    announcementId: passeio.id,
    parentUserId: marcosUserId,
    staffUserId: carla.user!.id,
    staffReadAll: true,
    messages: [
      { from: "parent", body: "Oi, professora! O passeio inclui lanche ou precisamos mandar tudo?", at: daysAgo(3, 18) },
      { from: "staff", body: "Oi, Marcos! A escola leva frutas, mas pedimos que mandem um lanche reforçado e água.", at: daysAgo(2, 8) },
      { from: "parent", body: "Perfeito, obrigado!", at: daysAgo(2, 9) },
    ],
  })

  await mkConversation({
    subject: "Atestado médico — Pedro",
    parentUserId: parentUserByEmail["fernanda@demo.whatschool.com"],
    staffUserId: secretary.id,
    staffReadAll: false,
    messages: [
      { from: "parent", body: "Bom dia! O Pedro está com febre e não vai hoje. Posso mandar o atestado por aqui?", at: daysAgo(0, 7) },
      { from: "parent", body: "Segue a foto do atestado em anexo assim que o médico liberar.", at: daysAgo(0, 8) },
    ],
  })

  await mkConversation({
    subject: "Segunda via do boleto",
    parentUserId: parentUserByEmail["tiago@demo.whatschool.com"],
    staffUserId: secretary.id,
    staffReadAll: true,
    status: "CLOSED",
    messages: [
      { from: "parent", body: "Boa tarde, consigo a segunda via do boleto de novembro?", at: daysAgo(6, 15) },
      { from: "staff", body: "Boa tarde, Tiago! Acabei de reenviar para o seu e-mail.", at: daysAgo(6, 16) },
      { from: "parent", body: "Recebi, obrigado!", at: daysAgo(6, 17) },
    ],
  })

  // ==================== AGENDA (LIÇÕES E EVENTOS) ====================
  const mkActivity = async (a: {
    teacherId: string
    classId: string
    subjectId?: string
    type: "HOMEWORK" | "NOTE" | "EVENT"
    title: string
    description: string
    dueDate?: Date
    publishedAt: Date
    readRatio: number
  }) => {
    const activity = await prisma.activity.create({
      data: {
        schoolId: SCHOOL_ID,
        teacherId: a.teacherId,
        classId: a.classId,
        subjectId: a.subjectId ?? null,
        type: a.type,
        title: a.title,
        description: a.description,
        dueDate: a.dueDate ?? null,
        sendToParents: true,
        publishedAt: a.publishedAt,
        createdAt: a.publishedAt,
      },
    })
    const recipients = lastMarcos(await parentsOfClass(a.classId))
    const readCount = Math.round(recipients.length * a.readRatio)
    await prisma.activityRecipient.createMany({
      data: recipients.map((userId, i) => ({
        activityId: activity.id,
        userId,
        provider: "PLATFORM" as const,
        status: i < readCount ? ("READ" as const) : ("SENT" as const),
        readAt: i < readCount ? new Date(a.publishedAt.getTime() + 7_200_000) : null,
      })),
    })
  }

  await mkActivity({
    teacherId: carla.id,
    classId: primeiroA.id,
    subjectId: subjects["Português"],
    type: "HOMEWORK",
    title: "Leitura: \"A Casa Sonolenta\"",
    description: "Ler o livro com a família e desenhar a parte de que mais gostou. Trazer o desenho na próxima aula.",
    dueDate: daysAhead(2, 8),
    publishedAt: daysAgo(1, 13),
    readRatio: 0.5,
  })
  await mkActivity({
    teacherId: rafael.id,
    classId: primeiroA.id,
    subjectId: subjects["Matemática"],
    type: "HOMEWORK",
    title: "Exercícios de adição até 20",
    description: "Fazer os exercícios das páginas 34 e 35 do caderno de atividades.",
    dueDate: daysAhead(4, 8),
    publishedAt: daysAgo(0, 12),
    readRatio: 0,
  })
  await mkActivity({
    teacherId: juliana.id,
    classId: segundoB.id,
    subjectId: subjects["Ciências"],
    type: "EVENT",
    title: "Feira de Ciências",
    description: "Apresentação dos projetos sobre o ciclo da água. As famílias estão convidadas! Pátio central, das 9h às 11h.",
    dueDate: daysAhead(8, 9),
    publishedAt: daysAgo(4, 10),
    readRatio: 0.7,
  })
  await mkActivity({
    teacherId: carla.id,
    classId: infantil.id,
    type: "NOTE", // recado: a interface não cria esse tipo, mas precisa exibi-lo (teste E2E de regressão)
    title: "Dia do brinquedo",
    description: "Nesta sexta é o dia do brinquedo! Cada criança pode trazer um brinquedo identificado com o nome.",
    dueDate: daysAhead(3, 8),
    publishedAt: daysAgo(2, 9),
    readRatio: 1,
  })

  await semearFeed()

  console.log("✅ Dados de demonstração criados.\n")
  if (BANCO_LOCAL) {
    console.log(`📝 Acessos (senha de todos: ${DEMO_PASSWORD}; admin usa admin123):`)
    console.log("   Admin:       admin@whatschool.com.br")
  } else {
    console.log("📝 Acessos (senha de todos: a de SEED_DEMO_PASSWORD):")
  }
  console.log("   Secretaria:  secretaria@demo.whatschool.com")
  console.log("   Professora:  professora@demo.whatschool.com")
  console.log("   Responsável: pai@demo.whatschool.com")
}

// ==================== FEED (REAÇÕES E PRESENÇA) ====================
// Um evento com confirmação de presença aberta e algumas respostas, um comunicado que pede
// ciente e reações em posts recentes. Idempotente por conta própria: também completa bancos que
// já tinham a demonstração de antes do feed. Lucas e Sofia (filhos do pai demo) ficam sem
// resposta, para o "Precisa de você" dele ter o que mostrar.
async function semearFeed() {
  const usuario = async (email: string) =>
    (await prisma.user.findFirst({ where: { schoolId: SCHOOL_ID, email }, select: { id: true } }))?.id ?? null
  const aluno = async (nome: string) =>
    (await prisma.student.findFirst({ where: { schoolId: SCHOOL_ID, user: { name: nome } }, select: { id: true } }))?.id ?? null

  const secretaria = await usuario("secretaria@demo.whatschool.com")
  const turmas = await prisma.class.findMany({
    where: { schoolId: SCHOOL_ID, name: { in: ["1º ano A", "2º ano B"] } },
    select: { id: true },
  })
  if (!secretaria || turmas.length < 2) {
    console.log("ℹ️  Feed: turmas de demonstração não encontradas, nada a fazer.")
    return
  }

  const responsaveisDaTurma = async (classId: string) => {
    const vinculos = await prisma.studentParent.findMany({
      where: { student: { classId, status: "ACTIVE" } },
      select: { parent: { select: { userId: true } } },
    })
    return [...new Set(vinculos.map((v) => v.parent.userId))]
  }

  // Evento da secretaria para duas turmas (um registro por turma, mesmo groupId), como a tela cria
  const TITULO_DO_EVENTO = "Piquenique de volta às aulas"
  if (!(await prisma.activity.findFirst({ where: { schoolId: SCHOOL_ID, title: TITULO_DO_EVENTO } }))) {
    const groupId = randomUUID()
    const publishedAt = daysAgo(0, 8)
    for (const turma of turmas) {
      const evento = await prisma.activity.create({
        data: {
          schoolId: SCHOOL_ID,
          teacherId: null,
          classId: turma.id,
          groupId,
          type: "EVENT",
          title: TITULO_DO_EVENTO,
          description:
            "Piquenique no parque ao lado da escola para começar o ano juntos. Cada família traz um prato para dividir. Confirme quantas pessoas vão!",
          dueDate: daysAhead(10, 9),
          sendToParents: true,
          allowReactions: true,
          requestsRsvp: true,
          rsvpDeadline: daysAhead(8, 18),
          publishedAt,
          createdAt: publishedAt,
        },
      })
      await prisma.activityRecipient.createMany({
        data: (await responsaveisDaTurma(turma.id)).map((userId) => ({
          activityId: evento.id,
          userId,
          provider: "PLATFORM" as const,
          status: "SENT" as const,
        })),
        skipDuplicates: true,
      })
    }
  }
  // Reações e respostas ficam no registro de menor id do envio (src/lib/feed/posts.ts)
  const evento = await prisma.activity.findFirst({
    where: { schoolId: SCHOOL_ID, title: TITULO_DO_EVENTO },
    orderBy: { id: "asc" },
    select: { id: true },
  })

  const respostas: [string, string, "ATTENDING" | "NOT_ATTENDING", number][] = [
    ["Laura Costa", "bruno@demo.whatschool.com", "ATTENDING", 3],
    ["Pedro Santos", "fernanda@demo.whatschool.com", "NOT_ATTENDING", 0],
    ["Helena Ribeiro", "tiago@demo.whatschool.com", "ATTENDING", 2],
  ]
  for (const [nome, email, response, guests] of respostas) {
    const [studentId, respondedById] = [await aluno(nome), await usuario(email)]
    if (!evento || !studentId || !respondedById) continue
    await prisma.eventRsvp.upsert({
      where: { activityId_studentId: { activityId: evento.id, studentId } },
      update: {},
      create: { schoolId: SCHOOL_ID, activityId: evento.id, studentId, respondedById, response, guests },
    })
  }

  // Comunicado que pede ciente, ainda sem leitura de ninguém
  const TITULO_DO_CIENTE = "Horário de entrada a partir de fevereiro"
  if (!(await prisma.announcement.findFirst({ where: { schoolId: SCHOOL_ID, title: TITULO_DO_CIENTE } }))) {
    const publishedAt = daysAgo(0, 7)
    const responsaveis = await prisma.parent.findMany({ where: { schoolId: SCHOOL_ID }, select: { userId: true } })
    const comunicado = await prisma.announcement.create({
      data: {
        schoolId: SCHOOL_ID,
        createdById: secretaria,
        category: "AVISOS",
        audienceType: "ALL_SCHOOL",
        title: TITULO_DO_CIENTE,
        content:
          "Queridas famílias,\n\nA partir de fevereiro, o portão abre às 7h10 e as aulas começam às 7h30. Pedimos que confirmem que leram este aviso.",
        allowReplies: true,
        requiresConfirmation: true,
        notifyViaWhatsapp: false,
        publishedAt,
        createdAt: publishedAt,
      },
    })
    await prisma.announcementRecipient.createMany({
      data: responsaveis.map(({ userId }) => ({
        announcementId: comunicado.id,
        userId,
        provider: "PLATFORM" as const,
        status: "SENT" as const,
        sentAt: publishedAt,
      })),
      skipDuplicates: true,
    })
  }

  // Reações em posts recentes (o pai demo não reage: as dele ficam para ele testar)
  const recesso = await prisma.announcement.findFirst({ where: { schoolId: SCHOOL_ID, title: "Recesso de fim de ano" }, select: { id: true } })
  const leitura = await prisma.activity.findFirst({ where: { schoolId: SCHOOL_ID, title: 'Leitura: "A Casa Sonolenta"' }, select: { id: true } })
  type Reacao = "CORACAO" | "PALMAS" | "RISO" | "UAU" | "OBRIGADO"
  const reacoes: [{ announcementId: string } | { activityId: string } | null, string, Reacao][] = [
    [recesso && { announcementId: recesso.id }, "fernanda@demo.whatschool.com", "CORACAO"],
    [recesso && { announcementId: recesso.id }, "bruno@demo.whatschool.com", "OBRIGADO"],
    [recesso && { announcementId: recesso.id }, "tiago@demo.whatschool.com", "PALMAS"],
    [leitura && { activityId: leitura.id }, "camila@demo.whatschool.com", "CORACAO"],
    [evento && { activityId: evento.id }, "bruno@demo.whatschool.com", "UAU"],
    [evento && { activityId: evento.id }, "tiago@demo.whatschool.com", "CORACAO"],
  ]
  for (const [post, email, reaction] of reacoes) {
    const userId = await usuario(email)
    if (!post || !userId) continue
    const where =
      "announcementId" in post
        ? { announcementId_userId: { announcementId: post.announcementId, userId } }
        : { activityId_userId: { activityId: post.activityId, userId } }
    await prisma.postReaction.upsert({ where, update: {}, create: { schoolId: SCHOOL_ID, userId, reaction, ...post } })
  }
  console.log("✅ Feed: evento com presença, comunicado com ciente e reações prontos.")
}

main()
  .catch((e) => {
    console.error("❌ Erro no seed de demonstração:", e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
