import { Sparkles } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { BarraDeCota } from "@/components/uso-ia/BarraDeCota"
import type { RelatorioDeIA } from "@/lib/queries/uso-ia"
import { comMaiuscula, diaEMes, dolar, NOME_DO_RECURSO, numero, reais, usos, USOS_POR_RECURSO } from "@/lib/uso-ia/regras"

// O uso de IA de uma escola no mês. A secretaria vê usos; o admin da plataforma vê também o custo
// em dólar e o uso por dia (`comCusto`).

interface Props {
  relatorio: RelatorioDeIA
  comCusto?: boolean
  cotacao?: number
}

export function RelatorioDaEscola({ relatorio, comCusto = false, cotacao = 0 }: Props) {
  const { escola, fuso } = relatorio
  const recursos = (["ASSISTANT", "LESSON"] as const).map(
    (recurso) => relatorio.porRecurso.find((item) => item.recurso === recurso) ?? { recurso, pedidos: 0, usos: 0, custoUsd: 0 },
  )

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{comMaiuscula(relatorio.mes)}</CardTitle>
          <CardDescription>
            Cada pergunta ao assistente usa {USOS_POR_RECURSO.ASSISTANT} e cada lição gerada usa {USOS_POR_RECURSO.LESSON}.
            A contagem zera no dia 1 de cada mês.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!escola.ativa && (
            <p role="status" className="rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900">
              A IA está desligada para esta escola: o assistente e o gerador de lição não respondem.
            </p>
          )}
          <div className="flex flex-wrap items-end justify-between gap-2">
            <p className="text-2xl font-bold" data-testid="uso-do-mes">
              {numero(relatorio.usos)} <span className="text-base font-normal text-muted-foreground">de {numero(escola.limite)} usos</span>
            </p>
            <p className="text-sm text-muted-foreground">
              {relatorio.restantes > 0 ? `Restam ${numero(relatorio.restantes)}` : "Cota do mês esgotada"} · renova em{" "}
              {diaEMes(relatorio.renovaEm, fuso)}
            </p>
          </div>
          <BarraDeCota porcentagem={relatorio.porcentagem} rotulo={`${relatorio.porcentagem}% da cota do mês usada`} />
          <div className="grid gap-3 sm:grid-cols-2">
            {recursos.map((item) => (
              <div key={item.recurso} className="rounded-md border p-3">
                <p className="text-sm text-muted-foreground">{NOME_DO_RECURSO[item.recurso]}</p>
                <p className="text-lg font-semibold">
                  {numero(item.pedidos)} <span className="text-sm font-normal text-muted-foreground">({usos(item.usos)})</span>
                </p>
                {comCusto && <p className="text-xs text-muted-foreground">{dolar(item.custoUsd)}</p>}
              </div>
            ))}
          </div>
          {comCusto && (
            <p className="text-sm text-muted-foreground">
              Custo do mês: <span className="font-medium text-foreground">{dolar(relatorio.custoUsd)}</span> (≈{" "}
              {reais(relatorio.custoUsd * cotacao)}), contando os pedidos que falharam.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Por pessoa</CardTitle>
          <CardDescription>Quem usou a IA neste mês</CardDescription>
        </CardHeader>
        <CardContent>
          {relatorio.porPessoa.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <Sparkles className="mx-auto mb-3 h-10 w-10 opacity-50" />
              <p>Ninguém usou a IA neste mês ainda.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 pr-4 font-medium">Pessoa</th>
                    <th className="py-2 pr-4 font-medium text-right">Perguntas</th>
                    <th className="py-2 pr-4 font-medium text-right">Lições</th>
                    <th className="py-2 pr-4 font-medium text-right">Usos</th>
                    {comCusto && <th className="py-2 font-medium text-right">Custo</th>}
                  </tr>
                </thead>
                <tbody>
                  {relatorio.porPessoa.map((pessoa, indice) => (
                    <tr key={`${pessoa.nome}-${indice}`} className="border-b last:border-0">
                      <td className="py-2 pr-4">
                        <p className="font-medium">{pessoa.nome}</p>
                        {pessoa.papel && <p className="text-xs text-muted-foreground">{pessoa.papel}</p>}
                      </td>
                      <td className="py-2 pr-4 text-right">{numero(pessoa.perguntas)}</td>
                      <td className="py-2 pr-4 text-right">{numero(pessoa.licoes)}</td>
                      <td className="py-2 pr-4 text-right font-medium">{numero(pessoa.usos)}</td>
                      {comCusto && <td className="py-2 text-right">{dolar(pessoa.custoUsd)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {comCusto && relatorio.porDia.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Por dia</CardTitle>
            <CardDescription>Dias deste mês com uso de IA, do mais recente</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 pr-4 font-medium">Dia</th>
                  <th className="py-2 pr-4 font-medium text-right">Pedidos</th>
                  <th className="py-2 pr-4 font-medium text-right">Usos</th>
                  <th className="py-2 font-medium text-right">Custo</th>
                </tr>
              </thead>
              <tbody>
                {relatorio.porDia.map((dia) => (
                  <tr key={dia.dia} className="border-b last:border-0">
                    <td className="py-2 pr-4">{dia.dia.split("-").reverse().slice(0, 2).join("/")}</td>
                    <td className="py-2 pr-4 text-right">{numero(dia.pedidos)}</td>
                    <td className="py-2 pr-4 text-right">{numero(dia.usos)}</td>
                    <td className="py-2 text-right">{dolar(dia.custoUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Últimos meses</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 pr-4 font-medium">Mês</th>
                <th className="py-2 pr-4 font-medium text-right">Usos</th>
                {comCusto && <th className="py-2 font-medium text-right">Custo</th>}
              </tr>
            </thead>
            <tbody>
              {relatorio.historico.map((mes) => (
                <tr key={mes.mes} className="border-b last:border-0">
                  <td className="py-2 pr-4">{comMaiuscula(mes.mes)}</td>
                  <td className="py-2 pr-4 text-right">{numero(mes.usos)}</td>
                  {comCusto && <td className="py-2 text-right">{dolar(mes.custoUsd)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
