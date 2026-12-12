import { BookOpen, CalendarDays, ClipboardList, StickyNote, type LucideIcon } from "lucide-react"

// Espelha o enum ActivityType de prisma/schema/academic.prisma.
// Hoje a interface só cria HOMEWORK e EVENT, mas toda tela que lê atividades
// precisa saber exibir os três tipos do banco.
export type ActivityType = "HOMEWORK" | "NOTE" | "EVENT"

export interface ActivityTypeConfig {
  label: string
  /** Rótulo da data: só a lição tem "Entrega"; evento e recado têm só a data (item 18 do QA) */
  dateLabel: string
  icon: LucideIcon
  bg: string
  color: string
  gradient: string
  chip: { bg: string; text: string; border: string; dot: string }
}

export const ACTIVITY_TYPE_CONFIG: Record<ActivityType, ActivityTypeConfig> = {
  HOMEWORK: {
    label: "Lição de Casa",
    dateLabel: "Entrega",
    icon: BookOpen,
    bg: "bg-amber-50",
    color: "text-amber-600",
    gradient: "from-amber-500 to-orange-500",
    chip: { bg: "bg-amber-100", text: "text-amber-700", border: "border-l-amber-500", dot: "bg-amber-500" },
  },
  NOTE: {
    label: "Recado",
    dateLabel: "Data",
    icon: StickyNote,
    bg: "bg-sky-50",
    color: "text-sky-600",
    gradient: "from-sky-500 to-cyan-500",
    chip: { bg: "bg-sky-100", text: "text-sky-700", border: "border-l-sky-500", dot: "bg-sky-500" },
  },
  EVENT: {
    label: "Evento",
    dateLabel: "Data",
    icon: CalendarDays,
    bg: "bg-purple-50",
    color: "text-purple-600",
    gradient: "from-purple-500 to-pink-500",
    chip: { bg: "bg-purple-100", text: "text-purple-700", border: "border-l-purple-500", dot: "bg-purple-500" },
  },
}

// Usado se o banco devolver um tipo que esta versão da interface não conhece:
// a tela mostra a atividade de forma neutra em vez de quebrar.
const FALLBACK_CONFIG: ActivityTypeConfig = {
  label: "Atividade",
  dateLabel: "Data",
  icon: ClipboardList,
  bg: "bg-gray-50",
  color: "text-gray-600",
  gradient: "from-gray-500 to-slate-500",
  chip: { bg: "bg-gray-100", text: "text-gray-700", border: "border-l-gray-500", dot: "bg-gray-500" },
}

export function getActivityTypeConfig(type: string | null | undefined): ActivityTypeConfig {
  return (type && ACTIVITY_TYPE_CONFIG[type as ActivityType]) || FALLBACK_CONFIG
}
