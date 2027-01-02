import Link from "next/link"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { School, GraduationCap } from "lucide-react"
import { authOptions } from "@/lib/auth"
import { getPainelDaProfessora } from "@/lib/queries/dashboard"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DashboardStatsGrid, ProximasAtividades, ComunicadosRecentes } from "@/components/dashboard"
import type { StatCard } from "@/components/dashboard"

// Item 12 do QA: a tela era só o título "Dashboard - Professor".
export default async function ProfessorDashboard() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")

  const painel = await getPainelDaProfessora(session.user.schoolId, session.user.id)
  const primeiroNome = session.user.name?.split(" ")[0] ?? ""

  const stats: StatCard[] = [
    { title: "Minhas turmas", value: painel.turmas.length, description: "Turmas em que você leciona", icon: School, color: "text-brand-600 bg-brand-100", href: "/teacher/classes" },
    { title: "Alunos", value: painel.totalDeAlunos, description: "Alunos ativos nas suas turmas", icon: GraduationCap, color: "text-success-600 bg-success-100", href: "/teacher/students" },
  ]

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Olá, {primeiroNome}!</h1>
        <p className="text-muted-foreground">Suas turmas, as próximas entregas e o que as famílias já leram.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
        <div className="space-y-6">
          <DashboardStatsGrid stats={stats} columns={2} />
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle>Turmas</CardTitle>
                <CardDescription>Alunos ativos em cada uma</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/teacher/students">Ver alunos</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {painel.turmas.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Você ainda não tem turmas vinculadas. Peça para a secretaria fazer o vínculo.
                </p>
              ) : (
                <ul className="space-y-2">
                  {painel.turmas.map((turma) => (
                    <li key={turma.id} className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-sm">
                      <span className="font-medium">{turma.name}</span>
                      <span className="text-muted-foreground">
                        {turma.alunos} {turma.alunos === 1 ? "aluno" : "alunos"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <ProximasAtividades
            atividades={painel.atividades}
            descricao="Das suas turmas, a partir de hoje"
            verTudo={{ href: "/teacher/activities", label: "Abrir agenda" }}
          />
          <ComunicadosRecentes
            comunicados={painel.comunicados}
            titulo="Comunicados que você enviou"
            descricao="Quantos responsáveis já leram"
            verTudo={{ href: "/teacher/communication", label: "Abrir comunicação" }}
          />
        </div>
      </div>
    </main>
  )
}
