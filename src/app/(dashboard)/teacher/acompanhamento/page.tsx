import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { getTeacherClasses } from "@/lib/queries/classes"
import { TelaDeAcompanhamento } from "@/components/interacoes/TelaDeAcompanhamento"

export const dynamic = "force-dynamic"

// Acompanhamento do professor: só as turmas em que ele dá aula (a API recusa as outras)
export default async function AcompanhamentoDoProfessorPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")
  const turmas = await getTeacherClasses(session.user.schoolId, session.user.id)
  return <TelaDeAcompanhamento papel="TEACHER" turmas={turmas.map((t) => ({ id: t.id, nome: t.name }))} />
}
