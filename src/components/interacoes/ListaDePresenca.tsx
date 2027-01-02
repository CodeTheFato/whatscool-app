"use client"

// Presença por aluno: filtro pela resposta (todos, vão, não vão, sem resposta), busca por aluno,
// turma ou responsável, e quem respondeu e quando. Lista longa aparece aos poucos.
import { useId, useMemo, useState } from "react"
import { Check, CircleDashed, Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { ResumoDePresenca } from "@/lib/feed/tipos"
import { FILTROS_DE_RESPOSTA, contarPorFiltro, filtrarAlunos, plural, quandoFoi, type FiltroDeResposta } from "./regras"

type Aluno = ResumoDePresenca["alunos"][number]

const POR_VEZ = 50

function Resposta({ aluno }: { aluno: Aluno }) {
  if (aluno.resposta === "VOU") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-xs font-medium text-success-800 ring-1 ring-success-200 ring-inset">
        <Check aria-hidden="true" className="size-3" />
        Vai · {plural(aluno.pessoas, "pessoa", "pessoas")}
      </span>
    )
  }
  if (aluno.resposta === "NAO_VOU") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger-50 px-2 py-0.5 text-xs font-medium text-danger-800 ring-1 ring-danger-200 ring-inset">
        <X aria-hidden="true" className="size-3" />
        Não vai
      </span>
    )
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      <CircleDashed aria-hidden="true" className="size-3" />
      Sem resposta
    </span>
  )
}

export function ListaDePresenca({ alunos, agora, mostrarTurma }: { alunos: Aluno[]; agora: Date; mostrarTurma: boolean }) {
  const id = useId()
  const [filtro, setFiltro] = useState<FiltroDeResposta>("todos")
  const [busca, setBusca] = useState("")
  const [limite, setLimite] = useState(POR_VEZ)

  const contagem = useMemo(() => contarPorFiltro(alunos), [alunos])
  const visiveis = useMemo(() => filtrarAlunos(alunos, filtro, busca), [alunos, filtro, busca])

  const escolher = (valor: FiltroDeResposta) => {
    setFiltro(valor)
    setLimite(POR_VEZ)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 @xl:flex-row @xl:items-center @xl:justify-between">
        <div role="group" aria-label="Filtrar pela resposta" className="flex flex-wrap gap-1.5">
          {FILTROS_DE_RESPOSTA.map((f) => (
            <button
              key={f.valor}
              type="button"
              aria-pressed={filtro === f.valor}
              onClick={() => escolher(f.valor)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                filtro === f.valor
                  ? "border-brand-600 bg-brand-600 text-brand-foreground"
                  : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {f.rotulo}
              <span className={cn("tabular-nums", filtro === f.valor ? "text-brand-foreground/80" : "text-muted-foreground")}>
                {contagem[f.valor]}
              </span>
            </button>
          ))}
        </div>
        <div className="relative @xl:w-60">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value)
              setLimite(POR_VEZ)
            }}
            placeholder="Buscar por nome"
            aria-label="Buscar na lista de presença"
            className="h-8 pl-8 text-sm"
          />
        </div>
      </div>

      <p id={`${id}-contagem`} aria-live="polite" className="sr-only">
        {plural(visiveis.length, "aluno na lista", "alunos na lista")}
      </p>

      {visiveis.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          {busca.trim() ? "Nenhum aluno encontrado com essa busca." : "Nenhum aluno com essa resposta."}
        </p>
      ) : (
        <ul aria-label="Alunos" aria-describedby={`${id}-contagem`} className="divide-y rounded-lg border">
          {visiveis.slice(0, limite).map((a) => (
            <li key={a.studentId} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{a.aluno}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[
                    mostrarTurma ? a.turma : null,
                    a.respondidoPor && a.respondidoEm ? `${a.respondidoPor} respondeu · ${quandoFoi(a.respondidoEm, agora)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "A família ainda não respondeu"}
                </p>
              </div>
              <Resposta aluno={a} />
            </li>
          ))}
        </ul>
      )}

      {visiveis.length > limite && (
        <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => setLimite((l) => l + POR_VEZ)}>
          Mostrar mais {Math.min(POR_VEZ, visiveis.length - limite)} · faltam {visiveis.length - limite}
        </Button>
      )}
    </div>
  )
}
