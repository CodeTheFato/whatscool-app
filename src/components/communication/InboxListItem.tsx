"use client"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  Megaphone,
  MessageSquare,
  Users,
  Eye,
  CheckCheck,
  GraduationCap,
} from "lucide-react"
import { getCategoryInfo } from "./categories"
import type { UnifiedItem } from "./types"

interface InboxListItemProps {
  item: UnifiedItem
  isSelected: boolean
  onClick: () => void
}

function formatRelativeTime(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return "agora"
  if (diffMin < 60) return `${diffMin} min`
  const diffH = Math.floor(diffMin / 60)
  if (diffH < 24) return `${diffH}h`
  const diffD = Math.floor(diffH / 24)
  if (diffD < 7) return `${diffD}d`
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
}

export default function InboxListItem({
  item,
  isSelected,
  onClick,
}: InboxListItemProps) {
  if (item.kind === "announcement") {
    return <AnnouncementListItem item={item} isSelected={isSelected} onClick={onClick} />
  }
  return <ConversationListItemCompact item={item} isSelected={isSelected} onClick={onClick} />
}

function AnnouncementListItem({
  item,
  isSelected,
  onClick,
}: {
  item: Extract<UnifiedItem, { kind: "announcement" }>
  isSelected: boolean
  onClick: () => void
}) {
  const ann = item.data
  const catInfo = getCategoryInfo(ann.category)
  const CatIcon = catInfo.icon
  const isUnread = ann.unread

  return (
    <button
      onClick={onClick}
      className={`w-full px-4 py-3 text-left transition-all border-b border-gray-100 hover:bg-gray-50 ${
        isSelected ? "bg-brand-50/80 border-l-2 border-l-brand-600" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`h-10 w-10 rounded-full ${catInfo.bg} flex items-center justify-center flex-shrink-0`}>
          <CatIcon className={`h-5 w-5 ${catInfo.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Badge variant="secondary" className="text-[10px] bg-highlight-50 text-highlight-600 border-0 px-1.5 py-0 flex-shrink-0">
                <Megaphone className="h-2.5 w-2.5 mr-0.5" />
                Comunicado
              </Badge>
              {isUnread && (
                <div className="h-2 w-2 rounded-full bg-brand-600 flex-shrink-0" />
              )}
            </div>
            <span className="text-[10px] text-muted-foreground flex-shrink-0">
              {formatRelativeTime(item.sortTimestamp)}
            </span>
          </div>
          <p className={`text-sm mt-1 truncate ${isUnread ? "font-bold text-gray-900" : "font-medium text-gray-700"}`}>
            {ann.title || "Sem título"}
          </p>
          <p className="text-xs text-muted-foreground truncate mt-0.5">
            {ann.content}
          </p>
          <div className="flex items-center gap-3 mt-1.5 text-[10px] text-muted-foreground">
            {ann.totalRecipients !== undefined && (
              <span className="flex items-center gap-0.5">
                <Users className="h-3 w-3" />
                {ann.totalRecipients}
              </span>
            )}
            {ann.totalRead !== undefined && (
              <span className="flex items-center gap-0.5">
                <Eye className="h-3 w-3" />
                {ann.totalRead}
              </span>
            )}
            {ann.totalConfirmed !== undefined && ann.requiresConfirmation && (
              <span className="flex items-center gap-0.5">
                <CheckCheck className="h-3 w-3" />
                {ann.totalConfirmed}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  )
}

function ConversationListItemCompact({
  item,
  isSelected,
  onClick,
}: {
  item: Extract<UnifiedItem, { kind: "conversation" }>
  isSelected: boolean
  onClick: () => void
}) {
  const conv = item.data

  return (
    <button
      onClick={onClick}
      className={`w-full px-4 py-3 text-left transition-all border-b border-gray-100 hover:bg-gray-50 ${
        isSelected ? "bg-brand-50/80 border-l-2 border-l-brand-600" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <Avatar className="h-10 w-10 flex-shrink-0">
          <AvatarFallback className="bg-gradient-to-br from-brand-600 to-highlight-600 text-white text-sm">
            {conv.displayName.charAt(0)}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {conv.announcementId ? (
                <Badge variant="secondary" className="text-[10px] bg-highlight-50 text-highlight-600 border-0 px-1.5 py-0 flex-shrink-0">
                  <GraduationCap className="h-2.5 w-2.5 mr-0.5" />
                  Resposta
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-[10px] bg-brand-50 text-brand-600 border-0 px-1.5 py-0 flex-shrink-0">
                  <MessageSquare className="h-2.5 w-2.5 mr-0.5" />
                  Conversa
                </Badge>
              )}
              {conv.unread && (
                <div className="h-2 w-2 rounded-full bg-brand-600 flex-shrink-0" />
              )}
            </div>
            <span className="text-[10px] text-muted-foreground flex-shrink-0">
              {formatRelativeTime(item.sortTimestamp)}
            </span>
          </div>
          <p className={`text-sm mt-1 truncate ${conv.unread ? "font-bold text-gray-900" : "font-medium text-gray-700"}`}>
            {conv.displayName}
          </p>
          <p className="text-xs text-muted-foreground truncate mt-0.5">
            {conv.subject}
          </p>
          {conv.lastMessagePreview && (
            <p className="text-xs text-muted-foreground/70 truncate mt-0.5">
              {conv.lastMessagePreview}
            </p>
          )}
        </div>
      </div>
    </button>
  )
}
