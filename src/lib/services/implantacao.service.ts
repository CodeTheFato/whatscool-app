import type { AuthChannel, UserRole } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { escolaImplantada } from "@/lib/acesso/implantacao"
import { ConviteService, canaisDoConvite } from "./convite.service"

// Implantação da escola e painel "Quem já entrou" (docs/domain/acesso.md).
// Enquanto a escola não termina a implantação (schools.onboarded_at vazio), nenhum aviso vai para os
// pais pelo WhatsApp e nenhum convite sai sozinho no cadastro; o envio em lote encerra a implantação.

export type StatusDoConvite = "ENTROU" | "CONVIDADO" | "VENCIDO" | "FALHOU" | "NAO_CONVIDADO" | "SEM_CONTATO"

interface UltimoConvite {
  sentAt: Date | null
  sendError: string | null
  expiresAt: Date
  usedAt: Date | null
}

export function statusDoConvite(
  pessoa: { isActive: boolean; role: UserRole; email: string | null; phone: string | null; emailBouncedAt: Date | null },
  convite: UltimoConvite | null,
  agora = new Date(),
): StatusDoConvite {
  if (pessoa.isActive) return "ENTROU"
  if (canaisDoConvite(pessoa).length === 0) return "SEM_CONTATO"
  if (!convite) return "NAO_CONVIDADO"
  if (!convite.sentAt) return "FALHOU"
  if (convite.expiresAt < agora) return "VENCIDO"
  return "CONVIDADO"
}

const PRECISA_DE_ENVIO: StatusDoConvite[] = ["NAO_CONVIDADO", "FALHOU", "VENCIDO"]

export interface PessoaDoPainel {
  userId: string
  nome: string
  papel: UserRole
  turmas: { id: string; nome: string }[]
  email: string | null
  celular: string | null
  status: StatusDoConvite
  convidadoEm: string | null
  canais: AuthChannel[]
  erro: string | null
  emailComProblema: boolean
  celularRepetido: boolean
}

async function carregarPessoas(schoolId: string): Promise<PessoaDoPainel[]> {
  const pessoas = await prisma.user.findMany({
    where: { schoolId, role: { in: ["SECRETARY", "TEACHER", "PARENT"] } },
    select: {
      id: true,
      name: true,
      role: true,
      email: true,
      phone: true,
      isActive: true,
      emailBouncedAt: true,
      teacher: { select: { classTeachers: { select: { class: { select: { id: true, name: true } } } } } },
      parent: {
        select: { studentParents: { select: { student: { select: { class: { select: { id: true, name: true } } } } } } },
      },
      authTokens: {
        where: { purpose: "INVITE" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { sentAt: true, sendError: true, expiresAt: true, usedAt: true, sentVia: true },
      },
    },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  })

  const contagemDeCelulares = new Map<string, number>()
  for (const p of pessoas) {
    if (p.role === "PARENT" && p.phone) contagemDeCelulares.set(p.phone, (contagemDeCelulares.get(p.phone) ?? 0) + 1)
  }

  return pessoas.map((p) => {
    const turmas = new Map<string, string>()
    for (const ct of p.teacher?.classTeachers ?? []) turmas.set(ct.class.id, ct.class.name)
    for (const sp of p.parent?.studentParents ?? []) {
      if (sp.student.class) turmas.set(sp.student.class.id, sp.student.class.name)
    }
    const convite = p.authTokens[0] ?? null
    return {
      userId: p.id,
      nome: p.name,
      papel: p.role,
      turmas: [...turmas].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true })),
      email: p.email,
      celular: p.phone,
      status: statusDoConvite(p, convite),
      convidadoEm: convite?.sentAt?.toISOString() ?? null,
      canais: convite?.sentVia ?? [],
      erro: convite?.sendError ?? null,
      emailComProblema: Boolean(p.emailBouncedAt),
      celularRepetido: p.role === "PARENT" && Boolean(p.phone) && (contagemDeCelulares.get(p.phone!) ?? 0) > 1,
    }
  })
}

// Vários envios ao mesmo tempo, sem passar de `limite` (a Meta e o Resend têm limite por segundo)
async function emParalelo<T, R>(itens: T[], limite: number, fazer: (item: T) => Promise<R>): Promise<R[]> {
  const resultados: R[] = new Array(itens.length)
  let proximo = 0
  const trabalhadores = Array.from({ length: Math.min(limite, itens.length) }, async () => {
    while (proximo < itens.length) {
      const i = proximo++
      resultados[i] = await fazer(itens[i])
    }
  })
  await Promise.all(trabalhadores)
  return resultados
}

export const ImplantacaoService = {
  async painel(schoolId: string) {
    const [escola, pessoas, turmas, alunos] = await Promise.all([
      prisma.school.findUnique({ where: { id: schoolId }, select: { name: true, onboardedAt: true } }),
      carregarPessoas(schoolId),
      prisma.class.findMany({ where: { schoolId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.student.count({ where: { schoolId, status: "ACTIVE" } }),
    ])
    if (!escola) throw new ApiError(404, "Escola não encontrada")

    const responsaveis = pessoas.filter((p) => p.papel === "PARENT")
    const resumo = {
      turmas: turmas.length,
      professores: pessoas.filter((p) => p.papel === "TEACHER").length,
      alunos,
      responsaveis: responsaveis.length,
      responsaveisSemCelular: responsaveis.filter((p) => !p.celular).length,
      entraram: pessoas.filter((p) => p.status === "ENTROU").length,
      aguardandoEnvio: pessoas.filter((p) => PRECISA_DE_ENVIO.includes(p.status)).length,
      convidados: pessoas.filter((p) => p.status === "CONVIDADO").length,
      semContato: pessoas.filter((p) => p.status === "SEM_CONTATO").length,
    }
    return {
      escola: { nome: escola.name, implantadaEm: escola.onboardedAt?.toISOString() ?? null },
      resumo,
      turmas,
      pessoas,
    }
  },

  // Envia o convite para quem ainda não recebeu (ou recebeu e venceu ou falhou).
  // Sem turma escolhida, é o envio de toda a escola e encerra a implantação.
  async enviarPendentes(schoolId: string, autorId: string, filtro: { classId?: string | null }) {
    const pessoas = await carregarPessoas(schoolId)
    const alvos = pessoas.filter(
      (p) => PRECISA_DE_ENVIO.includes(p.status) && (!filtro.classId || p.turmas.some((t) => t.id === filtro.classId)),
    )
    const resultados = await emParalelo(alvos, 5, (p) => ConviteService.enviarSemFalhar(p.userId, autorId))
    const enviados = resultados.filter((r) => r.enviado).length

    let implantadaAgora = false
    if (!filtro.classId) {
      const { count } = await prisma.school.updateMany({ where: { id: schoolId, onboardedAt: null }, data: { onboardedAt: new Date() } })
      implantadaAgora = count > 0
    }
    return { enviados, falharam: alvos.length - enviados, implantadaAgora }
  },

  escolaImplantada,
}
