import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { getActivityTypeConfig } from "@/components/activities/activity-types"
import { formatarDiaDaSemana } from "@/lib/utils/datas"
import type { ProximaAtividade } from "@/lib/queries/dashboard"

interface Props {
  atividades: ProximaAtividade[]
  descricao: string
  verTudo: { href: string; label: string }
}

export function ProximasAtividades({ atividades, descricao, verTudo }: Props) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Próximas lições e eventos</CardTitle>
          <CardDescription>{descricao}</CardDescription>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href={verTudo.href}>{verTudo.label}</Link>
        </Button>
      </CardHeader>
      <CardContent>
        {atividades.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nada marcado a partir de hoje.</p>
        ) : (
          <ul className="space-y-3">
            {atividades.map((atividade) => {
              const tipo = getActivityTypeConfig(atividade.type)
              const Icone = tipo.icon
              return (
                <li key={atividade.id} className="flex items-start gap-3 border-b pb-3 last:border-0 last:pb-0">
                  <div className={`rounded-full p-2 ${tipo.bg} ${tipo.color}`}>
                    <Icone className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{atividade.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {tipo.label} · {atividade.className}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-muted-foreground">
                    {formatarDiaDaSemana(atividade.dueDate)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
