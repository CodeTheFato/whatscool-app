import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { getSchoolClasses } from "@/lib/queries/classes"
import { TelaDeAcompanhamento } from "@/components/interacoes/TelaDeAcompanhamento"

export const dynamic = "force-dynamic"

// Acompanhamento da secretaria: todos os posts da escola, com filtro por qualquer turma
export default async function AcompanhamentoDaSecretariaPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")
  const turmas = await getSchoolClasses(session.user.schoolId)
  return <TelaDeAcompanhamento papel="SECRETARY" turmas={turmas.map((t) => ({ id: t.id, nome: t.name }))} />
}
