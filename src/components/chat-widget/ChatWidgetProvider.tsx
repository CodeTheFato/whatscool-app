"use client"

import { createContext, useContext, useState, useCallback } from "react"
import { useSession } from "next-auth/react"
import { useChatWidget, type ChatWidgetConfig } from "@/hooks/useChatWidget"
import { dbRoleToAppRole } from "@/config/sidebar-menus"
import type { CommunicationRole } from "@/components/communication/types"

export type WidgetMode = "collapsed" | "list" | "chat" | "full"

const staffEndpoints = {
  conversations: "/api/chat/conversations",
  conversationDetail: (id: string) => `/api/chat/conversations/${id}`,
  conversationMessages: (id: string) => `/api/chat/conversations/${id}/messages`,
  conversationPoll: (id: string) => `/api/chat/conversations/${id}/poll`,
  badges: "/api/chat/conversations/badges",
}

const parentEndpoints = {
  conversations: "/api/parents/conversations",
  conversationDetail: (id: string) => `/api/parents/conversations/${id}`,
  conversationMessages: (id: string) => `/api/parents/conversations/${id}`,
  conversationPoll: (id: string) => `/api/parents/conversations/${id}/poll`,
}

function getConfig(role: CommunicationRole): ChatWidgetConfig {
  if (role === "parents") {
    return { role, endpoints: parentEndpoints }
  }
  return { role, endpoints: staffEndpoints }
}

interface ChatWidgetContextValue extends ReturnType<typeof useChatWidget> {
  widgetMode: WidgetMode
  setWidgetMode: (mode: WidgetMode) => void
  openConversation: (id: string) => void
  toggleWidget: () => void
  role: CommunicationRole
}

const ChatWidgetContext = createContext<ChatWidgetContextValue | null>(null)

export function useChatWidgetContext() {
  const ctx = useContext(ChatWidgetContext)
  return ctx
}

function ChatWidgetInner({ role, children }: { role: CommunicationRole; children: React.ReactNode }) {
  const config = getConfig(role)
  const chat = useChatWidget(config)
  const [widgetMode, setWidgetMode] = useState<WidgetMode>("collapsed")

  const openConversation = useCallback((id: string) => {
    chat.setSelectedConversationId(id)
    setWidgetMode("chat")
  }, [chat])

  const toggleWidget = useCallback(() => {
    setWidgetMode((prev) => prev === "collapsed" ? "list" : "collapsed")
  }, [])

  return (
    <ChatWidgetContext.Provider
      value={{
        ...chat,
        widgetMode,
        setWidgetMode,
        openConversation,
        toggleWidget,
        role,
      }}
    >
      {children}
    </ChatWidgetContext.Provider>
  )
}

export default function ChatWidgetProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()

  if (status === "loading" || !session?.user?.role) {
    return <>{children}</>
  }

  const role = dbRoleToAppRole[session.user.role] as CommunicationRole | undefined
  if (!role || role === ("admin" as any)) {
    return <>{children}</>
  }

  return <ChatWidgetInner role={role}>{children}</ChatWidgetInner>
}
