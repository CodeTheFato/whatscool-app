import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { formatarData } from "@/lib/utils/datas"
import type { ComunicadoResumo } from "@/lib/queries/dashboard"

function publico(c: ComunicadoResumo) {
  if (c.audienceType === "ALL_SCHOOL") return "Escola inteira"
  if (c.audienceType === "CLASS") return c.className ? `Turma ${c.className}` : "Turma"
  return c.studentName ? `Família de ${c.studentName}` : "Individual"
}

interface Props {
  comunicados: ComunicadoResumo[]
  titulo: string
  descricao: string
  verTudo: { href: string; label: string }
}

export function ComunicadosRecentes({ comunicados, titulo, descricao, verTudo }: Props) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>{titulo}</CardTitle>
          <CardDescription>{descricao}</CardDescription>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href={verTudo.href}>{verTudo.label}</Link>
        </Button>
      </CardHeader>
      <CardContent>
        {comunicados.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum comunicado enviado ainda.</p>
        ) : (
          <ul className="space-y-3">
            {comunicados.map((c) => (
              <li key={c.id} className="border-b pb-3 last:border-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium">{c.title}</p>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatarData(c.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {publico(c)} · lido por {c.lidos} de {c.total}
                  {c.exigeConfirmacao && ` · ${c.confirmados} de ${c.total} confirmaram`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
