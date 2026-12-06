import { NextRequest } from "next/server"
import { requireRole, handleApiError, success } from "@/lib/api"
import { AnnouncementService } from "@/lib/services/announcement.service"

// Prévia do envio: quantos responsáveis recebem e quantas mensagens de WhatsApp sairiam,
// para quem publica ver antes de confirmar (item 13 do QA). Mesmas regras de público do POST.
export async function GET(request: NextRequest) {
  try {
    const user = await requireRole(["ADMIN", "SECRETARY", "TEACHER"])
    const { searchParams } = new URL(request.url)
    const data = await AnnouncementService.previewRecipients(user, {
      audienceType: searchParams.get("audienceType") ?? undefined,
      classId: searchParams.get("classId"),
      studentId: searchParams.get("studentId"),
    })
    return success(data)
  } catch (error) {
    return handleApiError(error, "Erro ao calcular os destinatários")
  }
}
