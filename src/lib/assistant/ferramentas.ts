import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod"
import { z } from "zod"
import type { AuthUser } from "@/lib/api"
import { prisma } from "@/lib/prisma"
import { getSchoolClasses, getTeacherClasses } from "@/lib/queries/classes"
import { getSchoolStudents, getTeacherStudents } from "@/lib/queries/students"
import { ActivityService } from "@/lib/services/activity.service"
import { AnnouncementService } from "@/lib/services/announcement.service"
import { contem, dataCurta, fimDoDia, inicioDoDia, trecho } from "./formato"

// Ferramentas do assistente: só consultas. Cada uma chama os mesmos serviços e queries das telas,
// com o usuário da sessão, então a IA vê exatamente o que a pessoa veria no app: a professora só
// as turmas dela, a secretaria a escola toda. Nenhuma ferramenta cria, altera ou envia nada.
//
// O resultado vai para a IA como JSON enxuto: sem IDs internos (exceto o do comunicado, que a
// ferramenta de pendências precisa), sem e-mail, telefone, CPF ou dados de saúde.

const TURNO: Record<string, string> = { MORNING: "manhã", AFTERNOON: "tarde", EVENING: "noite", FULL_TIME: "integral" }
const SITUACAO_DO_ALUNO: Record<string, string> = {
  ACTIVE: "ativo",
  INACTIVE: "inativo",
  TRANSFERRED: "transferido",
  GRADUATED: "formado",
}
const CATEGORIA: Record<string, string> = {
  COMUNICADOS: "comunicado",
  AVISOS: "aviso",
  BOLETOS: "boleto",
  ATRASO_BOLETOS: "atraso de boleto",
}
const TIPO_DE_ATIVIDADE: Record<string, string> = { HOMEWORK: "lição de casa", NOTE: "recado", EVENT: "evento" }

const LIMITE_DE_ALUNOS = 40
const LIMITE_DE_ATIVIDADES = 30
const LIMITE_DE_NOMES = 60

// Uma instância por campo: reaproveitar o mesmo schema vira $ref no JSON Schema das ferramentas
const dataISO = () => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD")

function json(valor: unknown): string {
  return JSON.stringify(valor)
}

function maisAlgunsSeCortou<T>(lista: T[], limite: number) {
  return { itens: lista.slice(0, limite), omitidos: Math.max(0, lista.length - limite) }
}

async function idDoProfessor(user: AuthUser): Promise<string | null> {
  const professor = await prisma.teacher.findFirst({
    where: { userId: user.id, schoolId: user.schoolId },
    select: { id: true },
  })
  return professor?.id ?? null
}

export function criarFerramentas(user: AuthUser, fuso: string) {
  const ehProfessor = user.role === "TEACHER"

  const listarTurmas = betaZodTool({
    name: "listar_turmas",
    description:
      "Lista as turmas que a pessoa pode ver (a professora, só as dela; a secretaria, todas), com série, turno, " +
      "número de alunos e professora responsável. Use para perguntas sobre turmas e quantidade de alunos.",
    inputSchema: z.object({}),
    run: async () => {
      const turmas = ehProfessor
        ? await getTeacherClasses(user.schoolId, user.id)
        : await getSchoolClasses(user.schoolId)
      return json({
        total: turmas.length,
        turmas: turmas.map((t) => ({
          nome: t.name,
          serie: t.grade,
          turno: TURNO[t.shift] ?? t.shift,
          alunos: t.currentStudents,
          vagas: t.maxStudents,
          professora_responsavel: t.teacher?.name ?? null,
        })),
      })
    },
  })

  const buscarAlunos = betaZodTool({
    name: "buscar_alunos",
    description:
      "Busca alunos por nome e/ou turma, com a situação da matrícula e os responsáveis (nome e parentesco). " +
      "Sem filtros, lista todos os alunos visíveis. Não traz telefone nem e-mail.",
    inputSchema: z.object({
      nome: z.string().describe("Parte do nome do aluno").optional(),
      turma: z.string().describe("Parte do nome da turma, como '5º ano A'").optional(),
    }),
    run: async ({ nome, turma }) => {
      const todos = ehProfessor
        ? await getTeacherStudents(user.schoolId, user.id)
        : await getSchoolStudents(user.schoolId)
      const encontrados = todos.filter((a) => contem(a.name, nome) && contem(a.class, turma))
      const { itens, omitidos } = maisAlgunsSeCortou(encontrados, LIMITE_DE_ALUNOS)
      return json({
        total: encontrados.length,
        omitidos,
        alunos: itens.map((a) => ({
          nome: a.name,
          turma: a.class,
          situacao: SITUACAO_DO_ALUNO[a.status] ?? a.status,
          responsaveis: a.parents.map((r) => ({
            nome: r.name,
            parentesco: r.kinship,
            conta_ativada: r.isActive,
          })),
        })),
      })
    },
  })

  const listarComunicados = betaZodTool({
    name: "listar_comunicados",
    description:
      "Lista comunicados e avisos enviados às famílias, do mais novo para o mais antigo, com quantas famílias " +
      "leram e confirmaram. Filtra por texto no título ou no conteúdo e por período de envio. " +
      "Devolve o id de cada comunicado, para usar em pendencias_do_comunicado.",
    inputSchema: z.object({
      busca: z.string().describe("Texto no título ou no conteúdo").optional(),
      desde: dataISO().describe("Enviados a partir deste dia (AAAA-MM-DD)").optional(),
      ate: dataISO().describe("Enviados até este dia (AAAA-MM-DD)").optional(),
      so_com_confirmacao: z.boolean().describe("Só os que pedem confirmação de recebimento").optional(),
      limite: z.number().int().min(1).max(20).describe("Quantos devolver (padrão 10)").optional(),
    }),
    run: async ({ busca, desde, ate, so_com_confirmacao, limite = 10 }) => {
      const inicio = desde ? inicioDoDia(desde, fuso) : null
      const fim = ate ? fimDoDia(ate, fuso) : null
      const todos = await AnnouncementService.listForStaff(user)
      const filtrados = todos.filter((c) => {
        const enviadoEm = new Date(c.publishedAt ?? c.createdAt)
        if (inicio && enviadoEm < inicio) return false
        if (fim && enviadoEm > fim) return false
        if (so_com_confirmacao && !c.requiresConfirmation) return false
        return contem(`${c.title} ${c.content}`, busca)
      })
      return json({
        total: filtrados.length,
        comunicados: filtrados.slice(0, limite).map((c) => ({
          id: c.id,
          titulo: c.title,
          tipo: CATEGORIA[c.category] ?? c.category,
          para:
            c.audienceType === "ALL_SCHOOL"
              ? "toda a escola"
              : c.audienceType === "CLASS"
                ? `turma ${c.class?.name ?? ""}`.trim()
                : c.audienceType === "STUDENT"
                  ? `família de ${c.student?.user?.name ?? "um aluno"}`
                  : "destinatários escolhidos",
          enviado_em: dataCurta(c.publishedAt ?? c.createdAt, fuso),
          enviado_por: c.creator?.name ?? null,
          pede_confirmacao: c.requiresConfirmation,
          familias: c.totalRecipients,
          leram: c.totalRead,
          confirmaram: c.requiresConfirmation ? c.totalConfirmed : null,
          trecho: trecho(c.content, 200),
        })),
      })
    },
  })

  const pendenciasDoComunicado = betaZodTool({
    name: "pendencias_do_comunicado",
    description:
      "Mostra, para um comunicado, quais responsáveis ainda não leram e, se ele pede confirmação, quais leram " +
      "mas não confirmaram, com o nome dos alunos de cada responsável. Use o id que listar_comunicados devolve.",
    inputSchema: z.object({
      comunicado_id: z.string().min(1).describe("O id devolvido por listar_comunicados"),
    }),
    run: async ({ comunicado_id }) => {
      const { requiresConfirmation, recipients } = await AnnouncementService.getRecipientDetails(comunicado_id, user)

      const responsaveis = await prisma.parent.findMany({
        where: { schoolId: user.schoolId, userId: { in: recipients.map((r) => r.userId) } },
        select: {
          userId: true,
          studentParents: {
            select: { student: { select: { user: { select: { name: true } }, class: { select: { name: true } } } } },
          },
        },
      })
      const alunosDe = new Map(
        responsaveis.map((r) => [
          r.userId,
          r.studentParents.map(({ student }) =>
            student.class ? `${student.user.name} (${student.class.name})` : student.user.name,
          ),
        ]),
      )
      const descrever = (r: (typeof recipients)[number]) => ({ responsavel: r.name, alunos: alunosDe.get(r.userId) ?? [] })

      const naoLeram = recipients.filter((r) => !r.readAt && !r.confirmedAt)
      const leramSemConfirmar = requiresConfirmation ? recipients.filter((r) => r.readAt && !r.confirmedAt) : []
      const confirmaram = recipients.filter((r) => r.confirmedAt).length
      const leram = recipients.filter((r) => r.readAt || r.confirmedAt).length

      const pendentes = maisAlgunsSeCortou(naoLeram, LIMITE_DE_NOMES)
      const semConfirmar = maisAlgunsSeCortou(leramSemConfirmar, LIMITE_DE_NOMES)
      return json({
        familias: recipients.length,
        leram,
        pede_confirmacao: requiresConfirmation,
        confirmaram: requiresConfirmation ? confirmaram : null,
        nao_leram: pendentes.itens.map(descrever),
        nao_leram_omitidos: pendentes.omitidos,
        leram_mas_nao_confirmaram: semConfirmar.itens.map(descrever),
        leram_mas_nao_confirmaram_omitidos: semConfirmar.omitidos,
      })
    },
  })

  const listarAtividades = betaZodTool({
    name: "listar_atividades",
    description:
      "Lista lições de casa, recados e eventos com data de entrega ou do evento dentro de um período, com turma, " +
      "disciplina, quem criou e quantas famílias leram. A professora vê as atividades que ela criou; a secretaria, " +
      "as da escola toda.",
    inputSchema: z.object({
      desde: dataISO().describe("Primeiro dia do período (AAAA-MM-DD)"),
      ate: dataISO().describe("Último dia do período (AAAA-MM-DD)"),
      tipo: z.enum(["HOMEWORK", "NOTE", "EVENT"]).describe("HOMEWORK = lição de casa, NOTE = recado, EVENT = evento").optional(),
      turma: z.string().describe("Parte do nome da turma").optional(),
    }),
    run: async ({ desde, ate, tipo, turma }) => {
      const periodo = { startDate: inicioDoDia(desde, fuso).toISOString(), endDate: fimDoDia(ate, fuso).toISOString() }
      let atividades: Array<{
        title: string
        description: string
        type: string
        dueDate: Date | null
        class: { name: string } | null
        subject: { name: string } | null
        teacherName?: string
        totalRecipients: number
        readCount: number
      }>
      if (ehProfessor) {
        const professor = await idDoProfessor(user)
        atividades = professor ? await ActivityService.listForTeacher(user.schoolId, professor, periodo) : []
      } else {
        atividades = await ActivityService.listForSchool(user.schoolId, periodo)
      }

      const filtradas = atividades
        .filter((a) => (!tipo || a.type === tipo) && contem(a.class?.name, turma))
        .sort((a, b) => new Date(a.dueDate ?? 0).getTime() - new Date(b.dueDate ?? 0).getTime())
      const { itens, omitidos } = maisAlgunsSeCortou(filtradas, LIMITE_DE_ATIVIDADES)
      return json({
        total: filtradas.length,
        omitidos,
        atividades: itens.map((a) => ({
          titulo: a.title,
          tipo: TIPO_DE_ATIVIDADE[a.type] ?? a.type,
          data: dataCurta(a.dueDate, fuso),
          turma: a.class?.name ?? null,
          disciplina: a.subject?.name ?? null,
          criada_por: ehProfessor ? user.name : (a.teacherName ?? null),
          familias: a.totalRecipients,
          leram: a.readCount,
          trecho: trecho(a.description, 160),
        })),
      })
    },
  })

  return [listarTurmas, buscarAlunos, listarComunicados, pendenciasDoComunicado, listarAtividades]
}
