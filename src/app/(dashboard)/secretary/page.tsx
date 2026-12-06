import Link from "next/link"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { BookOpen, GraduationCap, UserCheck, Users, KeyRound } from "lucide-react"
import { authOptions } from "@/lib/auth"
import { getPainelDaSecretaria } from "@/lib/queries/dashboard"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DashboardStatsGrid, ProximasAtividades, ComunicadosRecentes } from "@/components/dashboard"
import type { StatCard } from "@/components/dashboard"

export default async function SecretaryDashboard() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")

  const painel = await getPainelDaSecretaria(session.user.schoolId)
  const { totais, pendentes } = painel

  const stats: StatCard[] = [
    { title: "Turmas", value: totais.turmas, description: "Turmas cadastradas", icon: BookOpen, color: "text-blue-600 bg-blue-100", href: "/secretary/classes" },
    { title: "Alunos", value: totais.alunos, description: "Alunos ativos", icon: GraduationCap, color: "text-green-600 bg-green-100", href: "/secretary/students" },
    { title: "Responsáveis", value: totais.responsaveis, description: "Ligados aos alunos", icon: UserCheck, color: "text-purple-600 bg-purple-100", href: "/secretary/students" },
    { title: "Professores", value: totais.professores, description: "Professores ativos", icon: Users, color: "text-orange-600 bg-orange-100", href: "/secretary/teachers" },
  ]

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Painel da Secretaria</h1>
        <p className="text-muted-foreground">{session.user.schoolName ?? "Sua escola"} em números, com os dados de hoje.</p>
      </div>

      <DashboardStatsGrid stats={stats} />

      {(pendentes.responsaveis > 0 || pendentes.professores > 0) && (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader className="flex flex-row items-start gap-3 space-y-0">
            <KeyRound className="mt-0.5 h-5 w-5 text-amber-700" />
            <div>
              <CardTitle className="text-base text-amber-900">Contas aguardando ativação</CardTitle>
              <CardDescription className="text-amber-800">
                {pendentes.responsaveis} {pendentes.responsaveis === 1 ? "responsável" : "responsáveis"} e{" "}
                {pendentes.professores} {pendentes.professores === 1 ? "professor" : "professores"} ainda não definiram a senha.
                Enquanto isso, não veem comunicados no app.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" asChild>
              <Link href="/secretary/students">Ver alunos e responsáveis</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <ComunicadosRecentes
          comunicados={painel.comunicados}
          titulo="Últimos comunicados"
          descricao="Quantos responsáveis já leram"
          verTudo={{ href: "/secretary/communication", label: "Abrir comunicação" }}
        />
        <ProximasAtividades
          atividades={painel.atividades}
          descricao="Da escola inteira, a partir de hoje"
          verTudo={{ href: "/secretary/calendar", label: "Abrir calendário" }}
        />
      </div>
    </main>
  )
}
