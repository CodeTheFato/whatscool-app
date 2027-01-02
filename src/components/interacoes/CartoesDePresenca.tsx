// Os números da presença: cartões (vão, não vão, sem resposta, pessoas) e a barra fina com a
// divisão dos alunos. Os ícones dos cartões são a legenda da barra (mesma cor de cada fatia).
import { CheckCircle2, CircleDashed, Users, XCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { plural, type NumerosDaPresenca } from "./regras"

function Cartao({
  icone: Icone,
  corDoIcone,
  rotulo,
  valor,
  detalhe,
}: {
  icone: typeof Users
  corDoIcone: string
  rotulo: string
  valor: number
  detalhe: string
}) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icone aria-hidden="true" className={cn("size-3.5", corDoIcone)} />
        {rotulo}
      </dt>
      <dd className="mt-1.5">
        <span className="block text-2xl leading-none font-semibold text-foreground">{valor}</span>
        <span className="mt-1 block text-xs text-muted-foreground">{detalhe}</span>
      </dd>
    </div>
  )
}

export function CartoesDePresenca({ numeros }: { numeros: NumerosDaPresenca }) {
  const { alunos, responderam, vao, naoVao, semResposta, pessoas, pct } = numeros
  const fatias = [
    { chave: "vao", valor: vao, pct: pct.vao, cor: "bg-success-500", nome: vao === 1 ? "vai" : "vão" },
    { chave: "naoVao", valor: naoVao, pct: pct.naoVao, cor: "bg-danger-500", nome: naoVao === 1 ? "não vai" : "não vão" },
    { chave: "semResposta", valor: semResposta, pct: pct.semResposta, cor: "bg-muted-foreground/25", nome: "sem resposta" },
  ].filter((f) => f.valor > 0)
  const descricaoDaBarra = `${responderam} de ${plural(alunos, "aluno respondeu", "alunos responderam")}: ${fatias.map((f) => `${f.valor} ${f.nome}`).join(", ") || "ninguém ainda"}`

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
        <Cartao icone={CheckCircle2} corDoIcone="text-success-600" rotulo="Vão" valor={vao} detalhe={`${pct.vao}% dos alunos`} />
        <Cartao icone={XCircle} corDoIcone="text-danger-600" rotulo="Não vão" valor={naoVao} detalhe={`${pct.naoVao}% dos alunos`} />
        <Cartao
          icone={CircleDashed}
          corDoIcone="text-muted-foreground"
          rotulo="Sem resposta"
          valor={semResposta}
          detalhe={`${pct.semResposta}% dos alunos`}
        />
        <Cartao icone={Users} corDoIcone="text-brand-600" rotulo="Total de pessoas" valor={pessoas} detalhe="contando os alunos" />
      </dl>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
          <span>
            <span className="font-medium text-foreground">{responderam}</span> de {plural(alunos, "aluno respondeu", "alunos responderam")}
          </span>
          <span className="tabular-nums">{alunos > 0 ? Math.round((responderam / alunos) * 100) : 0}%</span>
        </div>
        <div role="img" aria-label={descricaoDaBarra} className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-muted">
          {fatias.map((f) => (
            <div key={f.chave} title={`${f.valor} ${f.nome}`} className={cn("h-full min-w-1 rounded-full", f.cor)} style={{ flex: `${f.valor} 1 0%` }} />
          ))}
        </div>
      </div>
    </div>
  )
}
