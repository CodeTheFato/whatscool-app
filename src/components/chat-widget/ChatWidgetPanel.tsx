"use client"

import { useEffect, useRef } from "react"
import { X, Maximize2, ArrowLeft, Send, Loader2 } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import ChatMessage from "@/components/communication/ChatMessage"
import { useChatWidgetContext } from "./ChatWidgetProvider"

export default function ChatWidgetPanel() {
  const ctx = useChatWidgetContext()

  if (!ctx) return null

  const {
    widgetMode,
    setWidgetMode,
    conversations,
    isLoadingConversations,
    selectedConversationId,
    openConversation,
    setSelectedConversationId,
    activeConversation,
    isLoadingActiveConversation,
    replyText,
    setReplyText,
    isSendingReply,
    handleSendReply,
    searchQuery,
    setSearchQuery,
    unreadOnly,
    setUnreadOnly,
    chatUnreadCount,
    messagesEndRef,
  } = ctx

  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Click outside to close
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        // Don't close if clicking the bubble
        const target = e.target as HTMLElement
        if (target.closest("[data-chat-bubble]")) return
        setWidgetMode("collapsed")
      }
    }

    if (widgetMode === "list" || widgetMode === "chat") {
      document.addEventListener("mousedown", handleClickOutside)
      return () => document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [widgetMode, setWidgetMode])

  // Escape to close
  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (widgetMode === "chat") {
          setSelectedConversationId(null)
          setWidgetMode("list")
        } else {
          setWidgetMode("collapsed")
        }
      }
    }
    document.addEventListener("keydown", handleEsc)
    return () => document.removeEventListener("keydown", handleEsc)
  }, [widgetMode, setWidgetMode, setSelectedConversationId])

  if (widgetMode !== "list" && widgetMode !== "chat") return null

  const showChat = widgetMode === "chat" && selectedConversationId

  return (
    <div
      ref={panelRef}
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-[380px] h-[min(520px,calc(100dvh-2rem))] bg-white rounded-2xl shadow-2xl border flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 fade-in duration-200"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-gradient-to-r from-brand-600 to-highlight-600 text-white">
        {showChat ? (
          <button
            onClick={() => {
              setSelectedConversationId(null)
              setWidgetMode("list")
            }}
            className="flex min-w-0 items-center gap-2 text-left hover:opacity-80 transition-opacity"
            aria-label="Voltar para a lista de conversas"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold truncate max-w-[220px]">
                {activeConversation?.displayName || "Conversa"}
              </span>
              {activeConversation?.subject && (
                <span className="block text-[11px] text-white/80 truncate max-w-[220px]">
                  {activeConversation.subject}
                </span>
              )}
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold">Mensagens</span>
            {chatUnreadCount > 0 && (
              <Badge className="bg-white/20 text-white border-0 text-[10px] h-5 px-1.5">
                {chatUnreadCount}
              </Badge>
            )}
          </div>
        )}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setWidgetMode("full")}
            className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
            title="Expandir"
            aria-label="Expandir mensagens"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setWidgetMode("collapsed")}
            className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
            title="Fechar"
            aria-label="Fechar mensagens"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showChat ? (
        /* Chat View */
        <div className="flex-1 flex flex-col min-h-0">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-3 py-2">
            {isLoadingActiveConversation ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
              </div>
            ) : (
              <div className="space-y-2">
                {activeConversation?.messages.map((msg) => (
                  <ChatMessage key={msg.id} message={msg} />
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Reply */}
          <div className="border-t p-3 flex items-center gap-2">
            <Input
              ref={inputRef}
              placeholder="Mensagem..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handleSendReply().then(() => inputRef.current?.focus())
                }
              }}
              disabled={isSendingReply}
              className="flex-1 h-9 text-sm"
            />
            <Button
              size="icon"
              className="h-9 w-9 bg-gradient-to-r from-brand-600 to-highlight-600 hover:from-brand-700 hover:to-highlight-700"
              onClick={() => handleSendReply().then(() => inputRef.current?.focus())}
              disabled={!replyText.trim() || isSendingReply}
              aria-label="Enviar mensagem"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        /* List View */
        <div className="flex-1 flex flex-col min-h-0">
          {/* Search & filters */}
          <div className="p-3 space-y-2">
            <Input
              placeholder="Pesquisar..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 text-sm"
            />
            <div className="flex gap-1.5">
              <button
                onClick={() => setUnreadOnly(false)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  !unreadOnly
                    ? "bg-brand-100 text-brand-700"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                Todas
              </button>
              <button
                onClick={() => setUnreadOnly(true)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  unreadOnly
                    ? "bg-brand-100 text-brand-700"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                Não lidas
              </button>
            </div>
          </div>

          {/* Conversation list */}
          <ScrollArea className="flex-1">
            {isLoadingConversations ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="text-center py-12 px-4">
                <p className="text-sm text-muted-foreground">Nenhuma conversa encontrada</p>
              </div>
            ) : (
              <div className="px-2 pb-2 space-y-1">
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => openConversation(conv.id)}
                    className="w-full flex items-center gap-3 p-3 rounded-xl text-left hover:bg-gray-50 transition-colors"
                  >
                    <Avatar className="h-10 w-10 flex-shrink-0">
                      <AvatarFallback className="bg-gradient-to-br from-brand-600 to-highlight-600 text-white text-sm font-bold">
                        {conv.displayName.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className={`text-sm truncate ${conv.unread ? "font-bold text-gray-900" : "font-semibold text-gray-800"}`}>
                          {conv.subject || "Conversa"}
                        </p>
                        <span className="text-[10px] text-muted-foreground flex-shrink-0 ml-2">
                          {conv.timestamp.toLocaleDateString("pt-BR", {
                            day: "2-digit",
                            month: "short",
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600 truncate">
                        {conv.displayName}
                        {conv.displaySubtitle && ` · ${conv.displaySubtitle}`}
                      </p>
                      {conv.lastMessagePreview && (
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {conv.lastMessagePreview}
                        </p>
                      )}
                    </div>
                    {conv.unread && (
                      <div className="h-2.5 w-2.5 rounded-full bg-brand-600 flex-shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>
      )}
    </div>
  )
}
