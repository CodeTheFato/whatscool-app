import Link from "next/link"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { BookOpen, GraduationCap, UserCheck, Users, KeyRound, Rocket, CheckCircle2, Circle } from "lucide-react"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getPainelDaSecretaria } from "@/lib/queries/dashboard"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DashboardStatsGrid, ProximasAtividades, ComunicadosRecentes } from "@/components/dashboard"
import type { StatCard } from "@/components/dashboard"

export default async function SecretaryDashboard() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")

  const [painel, escola] = await Promise.all([
    getPainelDaSecretaria(session.user.schoolId),
    prisma.school.findUnique({ where: { id: session.user.schoolId }, select: { onboardedAt: true } }),
  ])
  const { totais, pendentes } = painel
  const emImplantacao = !escola?.onboardedAt

  // Implantação: o que falta antes de convidar a escola toda (docs/domain/acesso.md)
  const passos = [
    { feito: totais.turmas > 0, texto: "Cadastrar as turmas", href: "/secretary/classes" },
    { feito: totais.professores > 0, texto: "Cadastrar os professores e ligar às turmas", href: "/secretary/teachers" },
    { feito: totais.alunos > 0, texto: "Cadastrar os alunos com o celular dos responsáveis", href: "/secretary/students" },
    { feito: false, texto: "Revisar e enviar os convites", href: "/secretary/convites" },
  ]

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

      {emImplantacao ? (
        <Card className="border-blue-200 bg-blue-50">
          <CardHeader className="flex flex-row items-start gap-3 space-y-0">
            <Rocket className="mt-0.5 h-5 w-5 text-blue-700" />
            <div>
              <CardTitle className="text-base text-blue-900">Implantação da escola</CardTitle>
              <CardDescription className="text-blue-800">
                Enquanto a implantação não termina, ninguém recebe mensagem: cadastre tudo com calma e envie os convites
                quando estiver pronto.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="space-y-2">
              {passos.map((passo) => (
                <li key={passo.texto} className="flex items-center gap-2 text-sm">
                  {passo.feito ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <Circle className="h-4 w-4 text-blue-400" />}
                  <Link href={passo.href} className={passo.feito ? "text-muted-foreground line-through" : "text-blue-900 hover:underline"}>
                    {passo.texto}
                  </Link>
                </li>
              ))}
            </ul>
            <Button size="sm" asChild>
              <Link href="/secretary/convites">Revisar e enviar os convites</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (pendentes.responsaveis > 0 || pendentes.professores > 0) && (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader className="flex flex-row items-start gap-3 space-y-0">
            <KeyRound className="mt-0.5 h-5 w-5 text-amber-700" />
            <div>
              <CardTitle className="text-base text-amber-900">Pessoas que ainda não entraram</CardTitle>
              <CardDescription className="text-amber-800">
                {pendentes.responsaveis} {pendentes.responsaveis === 1 ? "responsável" : "responsáveis"} e{" "}
                {pendentes.professores} {pendentes.professores === 1 ? "professor" : "professores"} ainda não entraram no Whatscool.
                Os responsáveis recebem os avisos pelo WhatsApp mesmo assim.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" asChild>
              <Link href="/secretary/convites">Ver convites</Link>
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
