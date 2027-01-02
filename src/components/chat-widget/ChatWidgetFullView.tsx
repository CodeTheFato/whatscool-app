"use client"

import { useRef } from "react"
import { X, Minimize2, Send, Loader2, MessageSquare } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import ChatMessage from "@/components/communication/ChatMessage"
import { useChatWidgetContext } from "./ChatWidgetProvider"

export default function ChatWidgetFullView() {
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

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  if (widgetMode !== "full") return null

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-5xl h-[85vh] bg-white rounded-2xl shadow-2xl flex overflow-hidden animate-in zoom-in-95 fade-in duration-200">
        {/* Left: Conversation List */}
        <div className="w-[340px] border-r flex flex-col">
          {/* Header */}
          <div className="px-4 py-4 border-b">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900">Mensagens</h2>
                {chatUnreadCount > 0 && (
                  <Badge className="bg-danger-500 text-white border-0 text-[10px] h-5 px-1.5">
                    {chatUnreadCount}
                  </Badge>
                )}
              </div>
              <button
                onClick={() => setWidgetMode("collapsed")}
                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                title="Fechar"
                aria-label="Fechar mensagens"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>

            <Input
              placeholder="Pesquisar..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 text-sm mb-2"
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

          {/* List */}
          <ScrollArea className="flex-1">
            {isLoadingConversations ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="text-center py-16 px-4">
                <p className="text-sm text-muted-foreground">Nenhuma conversa</p>
              </div>
            ) : (
              <div className="p-2 space-y-0.5">
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => openConversation(conv.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-colors ${
                      selectedConversationId === conv.id
                        ? "bg-brand-50"
                        : "hover:bg-gray-50"
                    }`}
                  >
                    <Avatar className="h-12 w-12 flex-shrink-0">
                      <AvatarFallback className="bg-gradient-to-br from-brand-600 to-highlight-600 text-white font-bold">
                        {conv.displayName.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className={`text-sm truncate ${conv.unread ? "font-bold text-gray-900" : "font-medium text-gray-700"}`}>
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
                        <p className={`text-xs truncate mt-0.5 ${conv.unread ? "text-gray-700 font-medium" : "text-muted-foreground"}`}>
                          {conv.lastMessagePreview.slice(0, 50)}
                          {conv.lastMessagePreview.length > 50 ? "..." : ""}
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

        {/* Right: Chat area */}
        <div className="flex-1 flex flex-col">
          {selectedConversationId && activeConversation ? (
            <>
              {/* Chat header */}
              <div className="px-6 py-4 border-b flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar className="h-10 w-10">
                    <AvatarFallback className="bg-gradient-to-br from-brand-600 to-highlight-600 text-white font-bold">
                      {activeConversation.displayName.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-sm font-bold text-gray-900">
                      {activeConversation.displayName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {activeConversation.subject}
                      {activeConversation.displaySubtitle && ` \u2022 ${activeConversation.displaySubtitle}`}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setSelectedConversationId(null)
                    setWidgetMode("chat")
                  }}
                  className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                  title="Minimizar"
                  aria-label="Minimizar"
                >
                  <Minimize2 className="h-4 w-4 text-gray-500" />
                </button>
              </div>

              {/* Messages */}
              <ScrollArea className="flex-1 px-6 py-4">
                {isLoadingActiveConversation ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeConversation.messages.map((msg) => (
                      <ChatMessage key={msg.id} message={msg} />
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </ScrollArea>

              {/* Reply */}
              <Separator />
              <div className="p-4 flex items-center gap-3">
                <Textarea
                  ref={textareaRef}
                  placeholder="Mensagem..."
                  className="flex-1 min-h-[44px] max-h-[100px] resize-none border-2 text-sm"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault()
                      handleSendReply().then(() => textareaRef.current?.focus())
                    }
                  }}
                  disabled={isSendingReply}
                />
                <Button
                  size="icon"
                  className="h-11 w-11 bg-gradient-to-r from-brand-600 to-highlight-600 hover:from-brand-700 hover:to-highlight-700"
                  onClick={() => handleSendReply().then(() => textareaRef.current?.focus())}
                  disabled={!replyText.trim() || isSendingReply}
                  aria-label="Enviar mensagem"
                >
                  <Send className="h-5 w-5" />
                </Button>
              </div>
            </>
          ) : (
            /* Empty state */
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <div className="h-20 w-20 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
                  <MessageSquare className="h-10 w-10 text-gray-300" />
                </div>
                <p className="text-lg font-bold text-gray-800 mb-1">Suas mensagens</p>
                <p className="text-sm text-muted-foreground">
                  Selecione uma conversa para visualizar
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
