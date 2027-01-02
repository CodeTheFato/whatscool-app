// Contadores do menu (GET /api/menu/contadores): só números que existem no banco, nada estimado.
import { prisma } from "@/lib/prisma"
import type { AuthUser } from "@/lib/api"
import { ConversationService } from "@/lib/services/conversation.service"
import { statusDoConvite, type StatusDoConvite } from "@/lib/services/implantacao.service"

export interface ContadoresDoMenu {
  /** Conversas e comunicados não lidos: o que a caixa de entrada de quem está logado mostra */
  mensagens: number
  /** Lições e eventos ainda não abertos (o responsável recebe; para a equipe é sempre 0) */
  atividades: number
  /** Secretaria: pessoas da escola esperando o convite (nunca convidadas, convite vencido ou que falhou) */
  convites: number
  /** O sino: conversas + comunicados + lições e eventos, como sempre foi (item 9 do QA) */
  notificacoes: number
}

const ZERADOS: ContadoresDoMenu = { mensagens: 0, atividades: 0, convites: 0, notificacoes: 0 }

// O mesmo critério do cartão "Aguardando envio" do painel de convites (ImplantacaoService.painel)
const AGUARDANDO_ENVIO: StatusDoConvite[] = ["NAO_CONVIDADO", "FALHOU", "VENCIDO"]

export async function convitesAguardandoEnvio(schoolId: string): Promise<number> {
  // Quem já entrou está ativo e não conta: a busca fica só nas contas que ainda não foram ativadas
  const pessoas = await prisma.user.findMany({
    where: { schoolId, role: { in: ["SECRETARY", "TEACHER", "PARENT"] }, isActive: false },
    select: {
      isActive: true,
      role: true,
      email: true,
      phone: true,
      emailBouncedAt: true,
      authTokens: {
        where: { purpose: "INVITE" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { sentAt: true, sendError: true, expiresAt: true, usedAt: true },
      },
    },
  })
  const agora = new Date()
  return pessoas.filter((pessoa) => AGUARDANDO_ENVIO.includes(statusDoConvite(pessoa, pessoa.authTokens[0] ?? null, agora)))
    .length
}

export async function contadoresDoMenu(user: AuthUser): Promise<ContadoresDoMenu> {
  // O admin da plataforma não tem caixa de entrada nem convites de escola
  if (user.role === "ADMIN") return ZERADOS

  const [naoLidos, convites] = await Promise.all([
    ConversationService.getBadges(user),
    user.role === "SECRETARY" ? convitesAguardandoEnvio(user.schoolId) : Promise.resolve(0),
  ])
  const mensagens = naoLidos.chatUnreadCount + naoLidos.announcementUnreadCount
  return {
    mensagens,
    atividades: naoLidos.activityUnreadCount,
    convites,
    notificacoes: mensagens + naoLidos.activityUnreadCount,
  }
}
