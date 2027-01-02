"use client"

import { MessageSquare } from "lucide-react"
import { useChatWidgetContext } from "./ChatWidgetProvider"

export default function ChatWidgetBubble() {
  const ctx = useChatWidgetContext()

  if (!ctx) return null

  const { chatUnreadCount, toggleWidget, widgetMode } = ctx

  if (widgetMode !== "collapsed") return null

  return (
    <button
      onClick={toggleWidget}
      aria-label="Abrir mensagens"
      // Sobe quando a página tem a barra fixa de salvar, para não cobrir o botão
      className="fixed bottom-4 right-4 h-12 w-12 sm:bottom-6 sm:right-6 sm:h-14 sm:w-14 [body:has([data-sticky-footer])_&]:bottom-28 z-50 rounded-full bg-gradient-to-br from-brand-600 to-highlight-600 text-white shadow-xl hover:shadow-2xl hover:scale-105 transition-all duration-200 flex items-center justify-center"
    >
      <MessageSquare className="h-5 w-5 sm:h-6 sm:w-6" />
      {chatUnreadCount > 0 && (
        <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-danger-500 text-white text-[10px] font-bold flex items-center justify-center">
          {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
        </span>
      )}
    </button>
  )
}
