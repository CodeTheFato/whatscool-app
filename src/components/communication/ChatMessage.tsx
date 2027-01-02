import { CheckCheck } from "lucide-react"
import type { ChatMessage as ChatMessageType } from "./types"

interface ChatMessageProps {
  message: ChatMessageType
}

export default function ChatMessage({ message }: ChatMessageProps) {
  return (
    <div className={`flex ${message.isOwn ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[70%] rounded-2xl px-3 py-2 shadow-sm ${
          message.isOwn
            ? "bg-gradient-to-br from-brand-600 to-highlight-600 text-white rounded-br-sm"
            : "bg-white border border-gray-200 rounded-tl-sm"
        }`}
      >
        {!message.isOwn && (
          <p className="text-[11px] font-semibold mb-0.5 text-muted-foreground">
            {message.senderName}
          </p>
        )}
        <p className="text-sm whitespace-pre-wrap leading-snug">
          {message.content}
        </p>
        <div
          className={`flex items-center justify-end gap-1 text-[10px] mt-1 ${
            message.isOwn ? "text-white/70" : "text-gray-400"
          }`}
        >
          <span>
            {message.timestamp.toLocaleTimeString("pt-BR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
          {message.isOwn && <CheckCheck className="h-3 w-3" />}
        </div>
      </div>
    </div>
  )
}
