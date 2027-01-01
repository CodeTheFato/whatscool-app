import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { ImplantacaoService } from "@/lib/services/implantacao.service"
import { PainelDeConvites } from "@/components/convites/PainelDeConvites"

export const dynamic = "force-dynamic"

export default async function ConvitesPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")
  const painel = await ImplantacaoService.painel(session.user.schoolId)
  return <PainelDeConvites painel={painel} />
}
