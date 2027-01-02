import Link from "next/link"
import { AlertTriangle, ChevronRight, DollarSign, MessageSquare, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DashboardStatsGrid, type StatCard } from "@/components/dashboard"
import { BarraDeCota } from "@/components/uso-ia/BarraDeCota"
import { getPainelDeIA } from "@/lib/queries/uso-ia"
import { dolar, numero, PADROES, reais, USOS_POR_RECURSO } from "@/lib/uso-ia/regras"

// Uso de IA da plataforma: custo do mês por escola, uso contra a cota e quem está perto do limite.
export const dynamic = "force-dynamic"

export default async function UsoDeIAPage() {
  const { mes, cotacao, totais, escolas } = await getPainelDeIA()

  const stats: StatCard[] = [
    {
      title: "Custo do mês",
      value: dolar(totais.custoUsd),
      description: `≈ ${reais(totais.custoBrl)} (dólar a ${reais(cotacao)})`,
      icon: DollarSign,
      color: "text-success-600 bg-success-100",
    },
    { title: "Usos", value: numero(totais.usos), description: "Perguntas e lições que deram certo", icon: Sparkles, color: "text-highlight-600 bg-highlight-100" },
    { title: "Pedidos à IA", value: numero(totais.pedidos), description: "Contando os que falharam", icon: MessageSquare, color: "text-brand-600 bg-brand-100" },
    {
      title: "Escolas perto do limite",
      value: totais.escolasEmAlerta,
      description: `Com ${PADROES.alertaEmPorcentagem}% ou mais da cota usada`,
      icon: AlertTriangle,
      color: "text-orange-600 bg-orange-100",
    },
  ]

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Uso de IA</h1>
        <p className="text-muted-foreground">
          Custo e uso de IA de cada escola em <span>{mes}</span>
        </p>
      </div>

      <DashboardStatsGrid stats={stats} />

      <Card>
        <CardHeader>
          <CardTitle>Por escola</CardTitle>
          <CardDescription>
            Cada pergunta ao assistente usa {USOS_POR_RECURSO.ASSISTANT} e cada lição gerada usa {USOS_POR_RECURSO.LESSON}. Clique
            na escola para ver o uso por pessoa e mudar a cota.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 pr-4 font-medium">Escola</th>
                <th className="py-2 pr-4 font-medium min-w-48">Usos no mês</th>
                <th className="py-2 pr-4 font-medium text-right">Pedidos</th>
                <th className="py-2 pr-4 font-medium text-right">Custo</th>
                <th className="py-2 pr-4 font-medium">IA</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {escolas.map((escola) => (
                <tr key={escola.id} className="border-b last:border-0">
                  <td className="py-3 pr-4">
                    <Link href={`/admin/ia/${escola.id}`} className="font-medium hover:underline">
                      {escola.nome}
                    </Link>
                    <p className="text-xs text-muted-foreground">{escola.cidade}</p>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="mb-1">
                      {numero(escola.usos)} / {numero(escola.limite)}
                      {escola.emAlerta && <span className="ml-2 text-xs font-medium text-warning-700">{escola.porcentagem}%</span>}
                    </p>
                    <BarraDeCota porcentagem={escola.porcentagem} rotulo={`${escola.nome}: ${escola.porcentagem}% da cota usada`} />
                  </td>
                  <td className="py-3 pr-4 text-right">{numero(escola.pedidos)}</td>
                  <td className="py-3 pr-4 text-right">
                    <p>{dolar(escola.custoUsd)}</p>
                    <p className="text-xs text-muted-foreground">{reais(escola.custoUsd * cotacao)}</p>
                  </td>
                  <td className="py-3 pr-4">
                    {escola.ativa ? (
                      <Badge className="bg-success-100 text-success-700 hover:bg-success-100">Ligada</Badge>
                    ) : (
                      <Badge variant="secondary">Desligada</Badge>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <Link href={`/admin/ia/${escola.id}`} aria-label={`Abrir o uso de IA de ${escola.nome}`} className="inline-flex text-muted-foreground hover:text-foreground">
                      <ChevronRight className="h-5 w-5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        O custo é calculado com a tabela de preços da Anthropic guardada no código, e a fatura oficial fica no Console da
        Anthropic. O valor em reais usa a cotação fixa de IA_COTACAO_DOLAR (padrão {reais(PADROES.cotacaoDoDolar)}).
      </p>
    </main>
  )
}
