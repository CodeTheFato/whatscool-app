"use client"

import { MessageSquare } from "lucide-react"

export default function InboxEmptyState() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center space-y-4">
        <div className="h-20 w-20 rounded-full border-2 border-gray-200 flex items-center justify-center mx-auto">
          <MessageSquare className="h-10 w-10 text-gray-300" />
        </div>
        <div>
          <p className="text-xl font-semibold text-gray-800">Suas mensagens</p>
          <p className="text-sm text-muted-foreground mt-1">
            Selecione uma comunicação para visualizar
          </p>
        </div>
      </div>
    </div>
  )
}
