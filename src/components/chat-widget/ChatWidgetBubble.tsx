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
      className="fixed bottom-6 right-6 z-50 h-14 w-14 rounded-full bg-gradient-to-br from-blue-600 to-purple-600 text-white shadow-xl hover:shadow-2xl hover:scale-105 transition-all duration-200 flex items-center justify-center"
    >
      <MessageSquare className="h-6 w-6" />
      {chatUnreadCount > 0 && (
        <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
          {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
        </span>
      )}
    </button>
  )
}
