"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  CalendarDays,
  Clock,
  Users,
  Sparkles,
  Smartphone,
  Monitor,
  Eye,
  UserRound,
} from "lucide-react"
import { getActivityTypeConfig, type ActivityType } from "./activity-types"
import { nomeDasTurmas, todasAsTurmas } from "@/lib/activities/envio"

export interface ActivityItem {
  id: string
  title: string
  description: string
  type: ActivityType
  dueDate: string | null
  maxScore?: number | null
  sendToParents: boolean
  notifyWhatsapp?: boolean
  aiGenerated: boolean
  publishedAt: string | null
  createdAt: string
  class?: { id: string; name: string; grade: string } | null
  /** Evento para várias turmas: todas elas (a lista mostra o evento uma vez) */
  classes?: { id: string; name: string; grade: string }[]
  subject?: { id: string; name: string } | null
  teacherName?: string
  totalRecipients?: number
  readCount?: number
  readAt?: string | null
  unread?: boolean
  /** Na agenda do responsável: os filhos dele na turma da atividade */
  studentNames?: string[]
}

const listaDeNomes = new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" })

interface ActivityCardProps {
  item: ActivityItem
  showStats?: boolean
  isSelected?: boolean
  onClick?: () => void
}

export default function ActivityCard({ item, showStats, isSelected, onClick }: ActivityCardProps) {
  const config = getActivityTypeConfig(item.type)
  const TypeIcon = config.icon

  const isOverdue =
    item.type === "HOMEWORK" && item.dueDate && new Date(item.dueDate) < new Date()

  const turmas = item.classes?.length ? item.classes : item.class ? [item.class] : []

  return (
    <Card
      className={`border-0 shadow-lg hover:shadow-xl transition-all duration-300 group ${
        onClick ? "cursor-pointer" : "cursor-default"
      } ${isSelected ? "ring-2 ring-highlight-500 shadow-highlight-100" : ""}`}
      onClick={onClick}
    >
      <CardContent className="p-6">
        <div className="flex items-start gap-4">
          <div
            className={`h-12 w-12 rounded-xl ${config.bg} flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform duration-200`}
          >
            <TypeIcon className={`h-6 w-6 ${config.color}`} />
          </div>
          <div className="flex-1 min-w-0">
            {/* Badges */}
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <Badge
                variant="secondary"
                className={`${config.bg} ${config.color} border-0 text-xs font-medium`}
              >
                {config.label}
              </Badge>

              {item.unread && (
                <Badge className="bg-danger-500 text-white border-0 text-[10px] animate-pulse">
                  Novo
                </Badge>
              )}

              {item.aiGenerated && (
                <Badge
                  variant="secondary"
                  className="bg-highlight-50 text-highlight-600 border-0 text-[10px] gap-1 font-medium"
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  IA
                </Badge>
              )}

              {isOverdue && (
                <Badge className="bg-danger-100 text-danger-600 border-0 text-[10px] font-medium">
                  Atrasado
                </Badge>
              )}

              {item.sendToParents && (
                item.notifyWhatsapp ? (
                  <Badge
                    variant="secondary"
                    className="bg-success-50 text-success-600 border-0 text-[10px] gap-1 font-medium"
                  >
                    <Smartphone className="h-2.5 w-2.5" />
                    WhatsApp
                  </Badge>
                ) : (
                  <Badge
                    variant="secondary"
                    className="bg-brand-50 text-brand-500 border-0 text-[10px] gap-1 font-medium"
                  >
                    <Monitor className="h-2.5 w-2.5" />
                    Plataforma
                  </Badge>
                )
              )}

              {item.subject && (
                <span className="text-xs text-muted-foreground">{item.subject.name}</span>
              )}
            </div>

            {/* Title */}
            <h3
              className={`text-base mb-1 group-hover:text-highlight-700 transition-colors ${
                item.unread ? "font-bold text-gray-900" : "font-semibold text-gray-700"
              }`}
            >
              {item.title}
            </h3>

            {/* Content preview */}
            <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">
              {item.description}
            </p>

            {/* Footer */}
            <div className="flex items-center gap-4 mt-3 pt-3 border-t text-xs text-muted-foreground flex-wrap">
              {item.studentNames && item.studentNames.length > 0 && (
                <span className="flex items-center gap-1.5 font-medium text-gray-700">
                  <UserRound className="h-3.5 w-3.5" />
                  Para {listaDeNomes.format(item.studentNames)}
                </span>
              )}

              {turmas.length > 0 && (
                <span className="flex items-center gap-1.5" title={todasAsTurmas(turmas)}>
                  <Users className="h-3.5 w-3.5" />
                  {nomeDasTurmas(turmas)}
                </span>
              )}

              {item.dueDate && (
                <span
                  className={`flex items-center gap-1.5 ${isOverdue ? "text-danger-500 font-medium" : ""}`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  {config.dateLabel}:{" "}
                  {new Date(item.dueDate).toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "short",
                  })}
                </span>
              )}

              {showStats && item.sendToParents && (
                <span className="flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5" />
                  {item.readCount ?? 0}/{item.totalRecipients ?? 0} visualizaram
                </span>
              )}

              <span className={`flex items-center gap-1.5 ${showStats ? "ml-auto" : ""}`}>
                <Clock className="h-3.5 w-3.5" />
                {new Date(item.createdAt).toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>

              {item.readAt && (
                <span className="flex items-center gap-1 text-brand-600">
                  <Eye className="h-3 w-3" />
                  Visualizado
                </span>
              )}

              {item.teacherName && (
                <span className="text-xs text-muted-foreground">
                  por {item.teacherName}
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
