"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { toast } from "sonner"
import type { Conversation, ChatMessage, CommunicationRole } from "@/components/communication/types"

// ==================== CONFIG ====================

export interface ChatWidgetConfig {
  role: CommunicationRole
  endpoints: {
    conversations: string
    conversationDetail: (id: string) => string
    conversationMessages: (id: string) => string
    conversationPoll: (id: string) => string
    badges?: string
  }
}

// ==================== MAPPERS ====================

function mapStaffConversation(conv: any): Conversation {
  const lastMessage = conv.messages[0]
  const parents = conv.participants.filter((p: any) => p.user.role === "PARENT")
  const firstParent = parents[0]?.user

  let studentName = "Aluno"
  if (firstParent?.parent?.studentParents && firstParent.parent.studentParents.length > 0) {
    studentName = firstParent.parent.studentParents[0].student.user.name
  }

  const messages: ChatMessage[] = conv.messages
    .map((msg: any) => ({
      id: msg.id,
      content: msg.body,
      timestamp: new Date(msg.createdAt),
      senderName: msg.sender.name || msg.sender.role,
      isOwn: msg.sender.role !== "PARENT",
    }))
    .reverse()

  return {
    id: conv.id,
    subject: conv.announcement?.title || conv.subject || "Conversa interna",
    displayName: firstParent?.name || "Responsável",
    displaySubtitle: studentName,
    announcementId: conv.announcementId || null,
    unread: conv.unread || false,
    timestamp: new Date(lastMessage?.createdAt || conv.createdAt),
    status: conv.status,
    lastMessagePreview: lastMessage?.body || null,
    messages,
  }
}

function mapStaffConversationDetail(data: any): Conversation {
  const parents = data.participants.filter((p: any) => p.user.role === "PARENT")
  const firstParent = parents[0]?.user

  let studentName = "Aluno"
  if (firstParent?.parent?.studentParents && firstParent.parent.studentParents.length > 0) {
    studentName = firstParent.parent.studentParents[0].student.user.name
  }

  const messages: ChatMessage[] = data.messages.map((msg: any) => ({
    id: msg.id,
    content: msg.body,
    timestamp: new Date(msg.createdAt),
    senderName: msg.sender.name || msg.sender.role,
    isOwn: msg.sender.role !== "PARENT",
  }))

  return {
    id: data.id,
    subject: data.announcement?.title || data.subject || "Conversa interna",
    displayName: firstParent?.name || "Responsável",
    displaySubtitle: studentName,
    announcementId: data.announcementId || null,
    unread: false,
    timestamp: new Date(data.createdAt),
    status: data.status,
    lastMessagePreview: null,
    messages,
  }
}

function mapParentConversation(conv: any): Conversation {
  return {
    id: conv.id,
    subject: conv.subject,
    displayName: conv.schoolSenderName || "Escola",
    displaySubtitle: "",
    announcementId: conv.announcementId || null,
    unread: conv.unread || false,
    timestamp: new Date(conv.timestamp || conv.updatedAt || conv.createdAt),
    status: conv.status || "OPEN",
    lastMessagePreview: conv.lastMessage?.content || null,
    messages: [],
  }
}

function mapParentConversationDetail(data: any): Conversation {
  const messages: ChatMessage[] = (data.messages || []).map((msg: any) => ({
    id: msg.id,
    content: msg.content,
    timestamp: new Date(msg.createdAt),
    senderName: msg.sender?.name || "Usuário",
    isOwn: !msg.isFromSchool,
  }))

  return {
    id: data.id,
    subject: data.subject,
    displayName: data.participants?.[0]?.name || "Escola",
    displaySubtitle: data.student?.name || "",
    announcementId: data.announcementId || null,
    unread: false,
    timestamp: new Date(data.createdAt),
    status: data.status || "OPEN",
    lastMessagePreview: null,
    messages,
  }
}

// ==================== HOOK ====================

export function useChatWidget(config: ChatWidgetConfig) {
  const isStaff = config.role === "secretary" || config.role === "teacher"

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [isLoadingConversations, setIsLoadingConversations] = useState(false)
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null)
  const [isLoadingActiveConversation, setIsLoadingActiveConversation] = useState(false)

  const [replyText, setReplyText] = useState("")
  const [isSendingReply, setIsSendingReply] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [unreadOnly, setUnreadOnly] = useState(false)

  const [chatUnreadCount, setChatUnreadCount] = useState(0)

  const messagesEndRef = useRef<HTMLDivElement>(null)

  // ==================== FETCH ====================

  const fetchConversations = useCallback(async () => {
    setIsLoadingConversations(true)
    try {
      const params = new URLSearchParams()
      if (unreadOnly) params.set("unread", "true")
      if (searchQuery) params.set("search", searchQuery)

      const response = await fetch(`${config.endpoints.conversations}?${params.toString()}`)
      if (!response.ok) throw new Error("Erro ao buscar conversas")
      const data = await response.json()

      const mapped = isStaff
        ? data.map(mapStaffConversation)
        : data.map(mapParentConversation)

      setConversations(mapped)
    } catch (error) {
      console.error("Erro ao buscar conversas:", error)
    } finally {
      setIsLoadingConversations(false)
    }
  }, [config.endpoints.conversations, unreadOnly, searchQuery, isStaff])

  const fetchBadges = useCallback(async () => {
    if (!config.endpoints.badges) {
      setChatUnreadCount(conversations.filter((c) => c.unread).length)
      return
    }
    try {
      const response = await fetch(config.endpoints.badges)
      if (!response.ok) return
      const data = await response.json()
      setChatUnreadCount(data.chatUnreadCount || 0)
    } catch (error) {
      console.error("Erro ao buscar badges:", error)
    }
  }, [config.endpoints.badges, conversations])

  const fetchConversationDetail = useCallback(
    async (conversationId: string) => {
      setIsLoadingActiveConversation(true)
      try {
        const response = await fetch(config.endpoints.conversationDetail(conversationId))
        if (!response.ok) throw new Error("Erro ao buscar conversa")
        const data = await response.json()

        const mapped = isStaff
          ? mapStaffConversationDetail(data)
          : mapParentConversationDetail(data)

        setActiveConversation(mapped)

        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === conversationId ? { ...conv, unread: false } : conv
          )
        )
      } catch (error) {
        console.error("Erro ao buscar conversa:", error)
        toast.error("Erro ao carregar conversa")
      } finally {
        setIsLoadingActiveConversation(false)
      }
    },
    [config.endpoints, isStaff]
  )

  // ==================== ACTIONS ====================

  const handleSendReply = useCallback(async () => {
    if (!replyText.trim() || !selectedConversationId || !activeConversation) return

    setIsSendingReply(true)
    try {
      const response = await fetch(
        config.endpoints.conversationMessages(selectedConversationId),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isStaff
              ? { body: replyText.trim() }
              : { content: replyText.trim() }
          ),
        }
      )

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Erro ao enviar mensagem")
      }

      const result = await response.json()
      const newMsg = isStaff ? result : result.data

      setActiveConversation((prev) => {
        if (!prev) return null
        return {
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: newMsg.id,
              content: newMsg.body || newMsg.content,
              timestamp: new Date(newMsg.createdAt),
              senderName: newMsg.sender?.name || "Você",
              isOwn: true,
            },
          ],
        }
      })

      setReplyText("")
      fetchConversations()
      if (config.endpoints.badges) fetchBadges()
    } catch (error) {
      console.error("Erro ao enviar resposta:", error)
      toast.error(error instanceof Error ? error.message : "Erro ao enviar resposta")
    } finally {
      setIsSendingReply(false)
    }
  }, [
    replyText,
    selectedConversationId,
    activeConversation,
    config.endpoints,
    isStaff,
    fetchConversations,
    fetchBadges,
  ])

  // ==================== POLLING ====================

  const pollForNewMessages = useCallback(
    async (conversationId: string) => {
      if (!activeConversation) return

      const lastMessageId =
        activeConversation.messages[activeConversation.messages.length - 1]?.id
      if (!lastMessageId) return

      try {
        const response = await fetch(
          `${config.endpoints.conversationPoll(conversationId)}?lastMessageId=${lastMessageId}`
        )
        if (!response.ok) return

        const data = await response.json()

        if (data.hasNewMessages && data.messages.length > 0) {
          setActiveConversation((prev) => {
            if (!prev) return null

            const existingIds = new Set(prev.messages.map((m) => m.id))
            const newMessages: ChatMessage[] = data.messages
              .filter((msg: any) => !existingIds.has(msg.id))
              .map((msg: any) => ({
                id: msg.id,
                content: msg.body || msg.content,
                timestamp: new Date(msg.createdAt),
                senderName: msg.sender?.name || "Usuário",
                isOwn: isStaff ? msg.sender?.role !== "PARENT" : !msg.isFromSchool,
              }))

            if (newMessages.length === 0) return prev

            return {
              ...prev,
              messages: [...prev.messages, ...newMessages],
            }
          })

          if (config.endpoints.badges) fetchBadges()
        }
      } catch (error) {
        console.error("Erro no polling:", error)
      }
    },
    [activeConversation, config.endpoints, isStaff, fetchBadges]
  )

  // ==================== EFFECTS ====================

  // Initial load
  useEffect(() => {
    fetchConversations()
    if (config.endpoints.badges) fetchBadges()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Refetch on filter change
  useEffect(() => {
    fetchConversations()
  }, [unreadOnly, searchQuery]) // eslint-disable-line react-hooks/exhaustive-deps

  // Load detail when selected
  useEffect(() => {
    if (selectedConversationId) {
      fetchConversationDetail(selectedConversationId)
    } else {
      setActiveConversation(null)
    }
  }, [selectedConversationId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll
  useEffect(() => {
    if (activeConversation?.messages.length) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [activeConversation?.messages])

  // Polling
  useEffect(() => {
    if (!selectedConversationId || !activeConversation) return

    const interval = setInterval(() => {
      pollForNewMessages(selectedConversationId)
    }, 5000)

    return () => clearInterval(interval)
  }, [selectedConversationId, activeConversation]) // eslint-disable-line react-hooks/exhaustive-deps

  // Badge from local data (parents)
  useEffect(() => {
    if (!config.endpoints.badges) {
      setChatUnreadCount(conversations.filter((c) => c.unread).length)
    }
  }, [conversations, config.endpoints.badges])

  return {
    conversations,
    isLoadingConversations,
    selectedConversationId,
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
    refreshConversations: fetchConversations,
  }
}
