// Como cada tipo de post aparece: nome, ícone e papel de cor (nunca a paleta do Tailwind direto).
import type { LucideIcon } from "lucide-react"
import { BookOpen, CalendarDays, Megaphone, StickyNote } from "lucide-react"
import type { ItemDoFeed, TipoDoPost } from "@/lib/feed/tipos"

export interface AparenciaDoTipo {
  nome: string
  /** Nome no plural, para o filtro */
  plural: string
  icone: LucideIcon
  /** Selo do tipo no cartão */
  selo: string
  /** Quadrado do ícone (Precisa de você) */
  fundoDoIcone: string
}

export const APARENCIA_DO_TIPO: Record<TipoDoPost, AparenciaDoTipo> = {
  COMUNICADO: {
    nome: "Comunicado",
    plural: "Comunicados",
    icone: Megaphone,
    selo: "bg-brand-50 text-brand-700 ring-brand-600/15",
    fundoDoIcone: "bg-brand-50 text-brand-600",
  },
  LICAO: {
    nome: "Lição",
    plural: "Lições",
    icone: BookOpen,
    selo: "bg-warning-50 text-warning-800 ring-warning-600/20",
    fundoDoIcone: "bg-warning-50 text-warning-700",
  },
  EVENTO: {
    nome: "Evento",
    plural: "Eventos",
    icone: CalendarDays,
    selo: "bg-highlight-50 text-highlight-700 ring-highlight-600/15",
    fundoDoIcone: "bg-highlight-50 text-highlight-600",
  },
  RECADO: {
    nome: "Recado",
    plural: "Recados",
    icone: StickyNote,
    selo: "bg-info-50 text-info-800 ring-info-600/20",
    fundoDoIcone: "bg-info-50 text-info-700",
  },
}

// Categoria do comunicado que vale mostrar no selo (as demais são só "Comunicado")
const CATEGORIA_NO_SELO: Record<string, string> = {
  BOLETOS: "Boleto",
  ATRASO_BOLETOS: "Boleto em atraso",
}

export function categoriaNoSelo(item: Pick<ItemDoFeed, "tipo" | "categoria">): string | null {
  return item.tipo === "COMUNICADO" && item.categoria ? (CATEGORIA_NO_SELO[item.categoria] ?? null) : null
}

/** Quem publicou, como as famílias entendem */
export const PAPEL_DO_AUTOR: Record<ItemDoFeed["autor"]["papel"], string> = {
  ADMIN: "Direção",
  SECRETARY: "Secretaria",
  TEACHER: "Professor(a)",
}

/** Cor do avatar de quem publicou: a escola (direção e secretaria) na cor da marca, professores no destaque */
export const COR_DO_AUTOR: Record<ItemDoFeed["autor"]["papel"], string> = {
  ADMIN: "bg-brand-100 text-brand-800",
  SECRETARY: "bg-brand-100 text-brand-800",
  TEACHER: "bg-highlight-100 text-highlight-800",
}
