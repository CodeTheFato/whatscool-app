"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Megaphone, MessagesSquare, Plus } from "lucide-react"
import AnnouncementsTab from "./AnnouncementsTab"
import { useCommunication } from "@/hooks/useCommunication"
import type { CommunicationConfig, UseCommunicationReturn } from "./types"

interface CommunicationPageProps {
  config: CommunicationConfig
  onNewCommunication?: () => void
  /** Expose hook return so the page wrapper can access refreshAfterAction, etc. */
  hookRef?: React.MutableRefObject<UseCommunicationReturn | null>
}

export default function CommunicationPage({
  config,
  onNewCommunication,
  hookRef,
}: CommunicationPageProps) {
  const comm = useCommunication(config)

  // Expose hook to parent via ref
  if (hookRef) {
    hookRef.current = comm
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-brand-50/30">
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-brand-600 to-highlight-600 flex items-center justify-center shadow-lg shadow-brand-500/20">
              <Megaphone className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-brand-600 to-highlight-600 bg-clip-text text-transparent">
                Comunicados
              </h1>
              <p className="text-sm text-muted-foreground">
                {config.canCreateAnnouncement
                  ? "Envie comunicados para turmas e responsáveis"
                  : "Comunicados da escola"}
              </p>
            </div>
          </div>
          {config.canCreateAnnouncement && onNewCommunication && (
            <Button
              onClick={onNewCommunication}
              className="gap-2 bg-gradient-to-r from-brand-600 to-highlight-600 hover:from-brand-700 hover:to-highlight-700 shadow-lg"
            >
              <Plus className="h-4 w-4" />
              Novo Comunicado
            </Button>
          )}
        </div>

        {/* Announcements */}
        <AnnouncementsTab
          config={config}
          announcements={comm.announcements}
          isLoading={comm.isLoadingAnnouncements}
          selectedAnnouncement={comm.selectedAnnouncement}
          onSelectAnnouncement={comm.setSelectedAnnouncement}
          announcementReply={comm.announcementReply}
          onAnnouncementReplyChange={comm.setAnnouncementReply}
          isSendingAnnouncementReply={comm.isSendingAnnouncementReply}
          onSendAnnouncementReply={comm.handleReplyToAnnouncement}
          onNewCommunication={onNewCommunication}
          onConfirm={comm.handleConfirm}
          isConfirming={comm.isConfirming}
          recipientDetails={comm.recipientDetails}
          isLoadingRecipients={comm.isLoadingRecipients}
        />
      </div>
    </div>
  )
}
