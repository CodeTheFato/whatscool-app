import Link from "next/link"
import { Building2, ChevronRight, GraduationCap, Plus, TrendingUp, Users } from "lucide-react"
import { getPainelDaPlataforma } from "@/lib/queries/dashboard"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DashboardStatsGrid } from "@/components/dashboard"
import type { StatCard } from "@/components/dashboard"

// Item 10 do QA: "Atividades recentes" eram inventadas e os totais vinham só da primeira página de escolas.
export default async function AdminDashboard() {
  const { escolas, totais } = await getPainelDaPlataforma()

  const stats: StatCard[] = [
    { title: "Escolas", value: totais.escolas, description: "Cadastradas na plataforma", icon: Building2, color: "text-brand-600 bg-brand-100", href: "/admin/schools" },
    { title: "Alunos", value: totais.alunos, description: "Somando todas as escolas", icon: GraduationCap, color: "text-success-600 bg-success-100" },
    { title: "Professores", value: totais.professores, description: "Somando todas as escolas", icon: Users, color: "text-highlight-600 bg-highlight-100" },
    { title: "Turmas", value: totais.turmas, description: "Somando todas as escolas", icon: TrendingUp, color: "text-orange-600 bg-orange-100" },
  ]

  return (
    <main className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-2">Painel da plataforma</h1>
          <p className="text-muted-foreground">Escolas cadastradas e o uso de cada uma</p>
        </div>
        <Button asChild>
          <Link href="/admin/schools/new">
            <Plus className="w-4 h-4 mr-2" />
            Nova escola
          </Link>
        </Button>
      </div>

      <DashboardStatsGrid stats={stats} />

      <Card>
        <CardHeader>
          <CardTitle>Uso por escola</CardTitle>
          <CardDescription>Comunicados e lições criados nos últimos 7 dias, e responsáveis que já ativaram a conta</CardDescription>
        </CardHeader>
        <CardContent>
          {escolas.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <Building2 className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>Nenhuma escola cadastrada ainda.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 pr-4 font-medium">Escola</th>
                    <th className="py-2 pr-4 font-medium text-right">Alunos</th>
                    <th className="py-2 pr-4 font-medium text-right">Professores</th>
                    <th className="py-2 pr-4 font-medium text-right">Turmas</th>
                    <th className="py-2 pr-4 font-medium text-right">Responsáveis ativos</th>
                    <th className="py-2 pr-4 font-medium text-right">Comunicados (7 dias)</th>
                    <th className="py-2 pr-4 font-medium text-right">Lições e eventos (7 dias)</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {escolas.map((escola) => (
                    <tr key={escola.id} className="border-b last:border-0">
                      <td className="py-3 pr-4">
                        <p className="font-medium">{escola.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {escola.city} - {escola.state}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-right">{escola.alunos}</td>
                      <td className="py-3 pr-4 text-right">{escola.professores}</td>
                      <td className="py-3 pr-4 text-right">{escola.turmas}</td>
                      <td className="py-3 pr-4 text-right">{escola.responsaveisAtivos}</td>
                      <td className="py-3 pr-4 text-right">{escola.comunicados7d}</td>
                      <td className="py-3 pr-4 text-right">{escola.atividades7d}</td>
                      <td className="py-3 text-right">
                        <Link href={`/admin/schools/${escola.id}`} aria-label={`Abrir ${escola.name}`} className="inline-flex text-muted-foreground hover:text-foreground">
                          <ChevronRight className="h-5 w-5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
