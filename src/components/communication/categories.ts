import {
  BellRing,
  DollarSign,
  AlertCircle,
  MessageSquare,
} from "lucide-react"
import type { CategoryInfo } from "./types"

export const CATEGORIES: CategoryInfo[] = [
  { id: "COMUNICADOS", label: "Comunicados", icon: BellRing, color: "text-highlight-600", bg: "bg-highlight-50" },
  { id: "BOLETOS", label: "Boletos", icon: DollarSign, color: "text-danger-600", bg: "bg-danger-50" },
  { id: "ATRASO_BOLETOS", label: "Atraso de Boletos", icon: AlertCircle, color: "text-warning-600", bg: "bg-warning-50" },
  { id: "AVISOS", label: "Avisos Gerais", icon: MessageSquare, color: "text-brand-600", bg: "bg-brand-50" },
]

export function getCategoryInfo(enumVal: string): CategoryInfo {
  return CATEGORIES.find((c) => c.id === enumVal) || CATEGORIES[0]
}
