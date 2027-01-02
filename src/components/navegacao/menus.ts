// Menus de cada papel: o menu lateral (computador e, no celular, a gaveta) e a barra inferior do celular.
// Para mudar um item, mude só aqui: o menu lateral, a barra inferior e o cabeçalho leem destes objetos.
import type { LucideIcon } from "lucide-react"
import {
  Building2,
  CalendarDays,
  ChartColumn,
  CircleUser,
  GraduationCap,
  House,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  NotebookPen,
  School,
  Send,
  Sparkles,
  Users,
} from "lucide-react"
import { dbRoleToAppRole, roleLabels } from "@/config/sidebar-menus"

export const PAPEIS = ["ADMIN", "SECRETARY", "TEACHER", "PARENT"] as const
/** O papel como está no banco e na sessão (session.user.role) */
export type Papel = (typeof PAPEIS)[number]

export function ehPapel(valor: unknown): valor is Papel {
  return typeof valor === "string" && (PAPEIS as readonly string[]).includes(valor)
}

/** Nome do papel para as pessoas ("Secretaria", "Responsável"...) */
export function rotuloDoPapel(papel: Papel): string {
  return roleLabels[dbRoleToAppRole[papel]]
}

/** Contadores que o menu mostra. Os números vêm de GET /api/menu/contadores (src/lib/queries/menu.ts). */
export type ChaveDoContador = "mensagens" | "atividades" | "convites"

// Como o leitor de tela lê cada contador ("Comunicação, 3 não lidas")
export const DESCRICAO_DO_CONTADOR: Record<ChaveDoContador, (total: number) => string> = {
  mensagens: (total) => `${total} ${total === 1 ? "não lida" : "não lidas"}`,
  atividades: (total) => `${total} ${total === 1 ? "nova" : "novas"}`,
  convites: (total) => `${total} ${total === 1 ? "pessoa aguardando convite" : "pessoas aguardando convite"}`,
}

// Não lidos usam a cor da marca; tarefa pendente (convites por enviar) usa a cor de atenção
export const TOM_DO_CONTADOR: Record<ChaveDoContador, string> = {
  mensagens: "bg-brand text-brand-foreground",
  atividades: "bg-brand text-brand-foreground",
  convites: "bg-warning-100 text-warning-800",
}

export interface ItemDoMenu {
  titulo: string
  href: string
  icone: LucideIcon
  contador?: ChaveDoContador
}

export interface GrupoDoMenu {
  titulo: string
  itens: ItemDoMenu[]
}

/** Tela inicial de cada papel (o logo do menu leva para ela) */
export const INICIO_DO_PAPEL: Record<Papel, string> = {
  ADMIN: "/admin",
  SECRETARY: "/secretary",
  TEACHER: "/teacher",
  PARENT: "/parents",
}

/** Onde cada papel lê as mensagens e os comunicados (o sino leva para cá). O admin da plataforma não tem. */
export const CAIXA_DE_ENTRADA: Partial<Record<Papel, string>> = {
  SECRETARY: "/secretary/communication",
  TEACHER: "/teacher/communication",
  PARENT: "/parents/messages",
}

export const MENU_LATERAL: Record<Papel, GrupoDoMenu[]> = {
  ADMIN: [
    {
      titulo: "Plataforma",
      itens: [
        { titulo: "Painel", href: "/admin", icone: LayoutDashboard },
        { titulo: "Escolas", href: "/admin/schools", icone: Building2 },
        { titulo: "Usuários", href: "/admin/users", icone: Users },
        { titulo: "Uso de IA", href: "/admin/ia", icone: Sparkles },
      ],
    },
  ],
  SECRETARY: [
    {
      titulo: "Geral",
      itens: [
        { titulo: "Painel", href: "/secretary", icone: LayoutDashboard },
        { titulo: "Calendário", href: "/secretary/calendar", icone: CalendarDays },
        { titulo: "Comunicação", href: "/secretary/communication", icone: MessagesSquare, contador: "mensagens" },
        { titulo: "Acompanhamento", href: "/secretary/acompanhamento", icone: ChartColumn },
      ],
    },
    {
      titulo: "Escola",
      itens: [
        { titulo: "Alunos", href: "/secretary/students", icone: Users },
        { titulo: "Professores", href: "/secretary/teachers", icone: GraduationCap },
        { titulo: "Turmas", href: "/secretary/classes", icone: School },
      ],
    },
    {
      titulo: "Gestão",
      itens: [
        { titulo: "Convites", href: "/secretary/convites", icone: Send, contador: "convites" },
        { titulo: "Uso de IA", href: "/secretary/ia", icone: Sparkles },
      ],
    },
  ],
  TEACHER: [
    {
      titulo: "Geral",
      itens: [
        { titulo: "Início", href: "/teacher", icone: House },
        { titulo: "Comunicação", href: "/teacher/communication", icone: MessagesSquare, contador: "mensagens" },
        { titulo: "Acompanhamento", href: "/teacher/acompanhamento", icone: ChartColumn },
      ],
    },
    {
      titulo: "Sala de aula",
      itens: [
        { titulo: "Agenda", href: "/teacher/activities", icone: NotebookPen },
        { titulo: "Calendário", href: "/teacher/calendar", icone: CalendarDays },
        { titulo: "Turmas", href: "/teacher/classes", icone: School },
        { titulo: "Alunos", href: "/teacher/students", icone: Users },
      ],
    },
  ],
  PARENT: [
    {
      titulo: "Geral",
      itens: [
        { titulo: "Início", href: "/parents", icone: House },
        { titulo: "Agenda", href: "/parents/activities", icone: NotebookPen, contador: "atividades" },
        { titulo: "Calendário", href: "/parents/calendar", icone: CalendarDays },
        { titulo: "Comunicação", href: "/parents/messages", icone: MessagesSquare, contador: "mensagens" },
      ],
    },
    {
      titulo: "Família",
      itens: [
        { titulo: "Filhos", href: "/parents/children", icone: Users },
        { titulo: "Minha conta", href: "/parents/conta", icone: CircleUser },
      ],
    },
  ],
}

/** Item da barra inferior: um link, ou "mais", que abre o menu completo numa gaveta */
export type ItemDaBarraInferior = (ItemDoMenu & { tipo?: "link" }) | { tipo: "mais"; titulo: string; icone: LucideIcon }

// Barra inferior do celular (abaixo de md): 4 ou 5 itens com rótulo curto.
// Só responsável e professor; secretaria e admin usam o menu lateral como gaveta.
export const BARRA_INFERIOR: Partial<Record<Papel, ItemDaBarraInferior[]>> = {
  PARENT: [
    { titulo: "Início", href: "/parents", icone: House },
    // O próximo PR troca este item pelo feed
    { titulo: "Atividades", href: "/parents/activities", icone: NotebookPen, contador: "atividades" },
    { titulo: "Calendário", href: "/parents/calendar", icone: CalendarDays },
    { titulo: "Conversas", href: "/parents/messages", icone: MessagesSquare, contador: "mensagens" },
    { titulo: "Filhos", href: "/parents/children", icone: Users },
  ],
  TEACHER: [
    { titulo: "Início", href: "/teacher", icone: House },
    { titulo: "Agenda", href: "/teacher/activities", icone: NotebookPen },
    { titulo: "Calendário", href: "/teacher/calendar", icone: CalendarDays },
    { titulo: "Conversas", href: "/teacher/communication", icone: MessagesSquare, contador: "mensagens" },
    // Turmas, Alunos e Acompanhamento ficam no menu completo
    { tipo: "mais", titulo: "Mais", icone: Menu },
  ],
}

export function temBarraInferior(papel: Papel): boolean {
  return Boolean(BARRA_INFERIOR[papel]?.length)
}
