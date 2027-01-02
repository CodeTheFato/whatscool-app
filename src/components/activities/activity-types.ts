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
    bg: "bg-warning-50",
    color: "text-warning-600",
    gradient: "from-warning-500 to-orange-500",
    chip: { bg: "bg-warning-100", text: "text-warning-700", border: "border-l-warning-500", dot: "bg-warning-500" },
  },
  NOTE: {
    label: "Recado",
    dateLabel: "Data",
    icon: StickyNote,
    bg: "bg-info-50",
    color: "text-info-600",
    gradient: "from-info-500 to-info-500",
    chip: { bg: "bg-info-100", text: "text-info-700", border: "border-l-info-500", dot: "bg-info-500" },
  },
  EVENT: {
    label: "Evento",
    dateLabel: "Data",
    icon: CalendarDays,
    bg: "bg-highlight-50",
    color: "text-highlight-600",
    gradient: "from-highlight-500 to-pink-500",
    chip: { bg: "bg-highlight-100", text: "text-highlight-700", border: "border-l-highlight-500", dot: "bg-highlight-500" },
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
