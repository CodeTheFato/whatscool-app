"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  ArrowLeft,
  Clock,
  Users,
  Eye,
  MessageSquare,
  CheckCheck,
  Lock,
  Unlock,
  Smartphone,
  Monitor,
  Loader2,
} from "lucide-react"
import { getCategoryInfo } from "./categories"
import { PainelDeInteracoes } from "@/components/interacoes/PainelDeInteracoes"
import type { AnnouncementItem, RecipientDetail, CommunicationConfig } from "./types"

interface AnnouncementDetailViewProps {
  announcement: AnnouncementItem
  config: CommunicationConfig
  recipientDetails: RecipientDetail[] | null
  isLoadingRecipients: boolean
  onBack?: () => void
}

export default function AnnouncementDetailView({
  announcement: ann,
  config,
  recipientDetails,
  isLoadingRecipients,
  onBack,
}: AnnouncementDetailViewProps) {
  const catInfo = getCategoryInfo(ann.category)
  const CatIcon = catInfo.icon
  const isStaff = config.role === "secretary" || config.role === "teacher"

  const getAudienceLabel = () => {
    if (ann.audienceType === "CLASS" && ann.class) return ann.class.name
    if (ann.audienceType === "STUDENT" && ann.student) return ann.student.user.name
    if (ann.audienceType === "ALL_SCHOOL") return "Toda a escola"
    return ""
  }

  const totalRecipients = recipientDetails?.length ?? 0
  const totalRead = recipientDetails?.filter((r) => r.readAt !== null).length ?? 0
  const totalConfirmed = recipientDetails?.filter((r) => r.confirmedAt !== null).length ?? 0

  const getStatusInfo = (r: RecipientDetail) => {
    if (r.confirmedAt) {
      return { label: "Confirmou", color: "text-success-600", bg: "bg-success-100", icon: CheckCheck, time: r.confirmedAt }
    }
    if (r.readAt) {
      return { label: "Visualizou", color: "text-brand-600", bg: "bg-brand-100", icon: Eye, time: r.readAt }
    }
    return { label: "Pendente", color: "text-gray-400", bg: "bg-gray-100", icon: Clock, time: null }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b flex-shrink-0">
        {onBack && (
          <Button size="icon" variant="ghost" className="h-8 w-8 md:hidden" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
        )}
        <div className={`h-10 w-10 rounded-full ${catInfo.bg} flex items-center justify-center flex-shrink-0`}>
          <CatIcon className={`h-5 w-5 ${catInfo.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900 truncate">
            {ann.title || "Sem título"}
          </p>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{ann.creator?.name}</span>
            <span>&bull;</span>
            <span>
              {new Date(ann.publishedAt || ann.createdAt).toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-6 space-y-6">
          {/* Badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="secondary" className={`${catInfo.bg} ${catInfo.color} border-0 text-xs`}>
              {catInfo.label}
            </Badge>

            {ann.allowReplies !== false ? (
              <Badge variant="secondary" className="bg-success-50 text-success-600 border-0 text-xs gap-1">
                <Unlock className="h-3 w-3" />
                Respostas abertas
              </Badge>
            ) : (
              <Badge variant="secondary" className="bg-gray-100 text-gray-400 border-0 text-xs gap-1">
                <Lock className="h-3 w-3" />
                Respostas bloqueadas
              </Badge>
            )}

            {ann.requiresConfirmation && (
              <Badge variant="secondary" className="bg-brand-50 text-brand-600 border-0 text-xs gap-1">
                <CheckCheck className="h-3 w-3" />
                Exige confirmação
              </Badge>
            )}

            {ann.notifyViaWhatsapp ? (
              <Badge variant="secondary" className="bg-success-50 text-success-600 border-0 text-xs gap-1">
                <Smartphone className="h-3 w-3" />
                WhatsApp
              </Badge>
            ) : (
              <Badge variant="secondary" className="bg-brand-50 text-brand-500 border-0 text-xs gap-1">
                <Monitor className="h-3 w-3" />
                Plataforma
              </Badge>
            )}

            {getAudienceLabel() && (
              <Badge variant="secondary" className="bg-gray-100 text-gray-600 border-0 text-xs gap-1">
                <Users className="h-3 w-3" />
                {getAudienceLabel()}
              </Badge>
            )}
          </div>

          {/* Full content */}
          <div className="prose prose-sm max-w-none">
            <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
              {ann.content}
            </p>
          </div>

          {/* Stats — Staff only */}
          {isStaff && (
            <>
              <Separator />

              <div className="space-y-4">
                {/* Summary stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-gray-50">
                    <Users className="h-4 w-4 text-gray-500" />
                    <div>
                      <p className="text-sm font-bold text-gray-700">{ann.totalRecipients ?? totalRecipients}</p>
                      <p className="text-[10px] text-gray-500">destinatários</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-brand-50">
                    <Eye className="h-4 w-4 text-brand-600" />
                    <div>
                      <p className="text-sm font-bold text-brand-700">{ann.totalRead ?? totalRead}</p>
                      <p className="text-[10px] text-brand-600">visualizaram</p>
                    </div>
                  </div>
                  {ann.requiresConfirmation && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-success-50">
                      <CheckCheck className="h-4 w-4 text-success-600" />
                      <div>
                        <p className="text-sm font-bold text-success-700">{ann.totalConfirmed ?? totalConfirmed}</p>
                        <p className="text-[10px] text-success-600">confirmaram</p>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-highlight-50">
                    <MessageSquare className="h-4 w-4 text-highlight-600" />
                    <div>
                      <p className="text-sm font-bold text-highlight-700">{ann.totalConversations ?? 0}</p>
                      <p className="text-[10px] text-highlight-600">respostas</p>
                    </div>
                  </div>
                </div>

                {/* Recipient list */}
                {isLoadingRecipients ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    <span className="ml-2 text-sm text-muted-foreground">Carregando destinatários...</span>
                  </div>
                ) : recipientDetails && recipientDetails.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Destinatários
                    </p>
                    {recipientDetails.map((r) => {
                      const status = getStatusInfo(r)
                      const StatusIcon = status.icon
                      return (
                        <div
                          key={r.userId}
                          className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          <div className={`h-8 w-8 rounded-full ${status.bg} flex items-center justify-center flex-shrink-0`}>
                            <StatusIcon className={`h-4 w-4 ${status.color}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{r.name}</p>
                            <p className={`text-[11px] ${status.color}`}>
                              {status.label}
                              {status.time && (
                                <> &bull; {new Date(status.time).toLocaleDateString("pt-BR", {
                                  day: "2-digit",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}</>
                              )}
                            </p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : null}
              </div>

              {/* Reações e presença das famílias */}
              <Separator />
              <PainelDeInteracoes key={ann.id} origem="comunicado" id={ann.id} />
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
