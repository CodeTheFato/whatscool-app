import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { mascararCelular } from "@/lib/acesso/destino"
import { MinhaConta } from "@/components/parents/MinhaConta"

export const dynamic = "force-dynamic"

export default async function ContaDoResponsavelPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) redirect("/login")

  const conta = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      phone: true,
      email: true,
      school: { select: { name: true } },
      consents: { where: { revokedAt: null }, orderBy: { acceptedAt: "desc" }, take: 1, select: { acceptedAt: true, termsVersion: true } },
    },
  })
  if (!conta) redirect("/login")

  return (
    <MinhaConta
      nome={conta.name}
      escola={conta.school?.name ?? ""}
      celular={conta.phone ? mascararCelular(conta.phone) : null}
      email={conta.email}
      aceiteEm={conta.consents[0]?.acceptedAt.toISOString() ?? null}
    />
  )
}
