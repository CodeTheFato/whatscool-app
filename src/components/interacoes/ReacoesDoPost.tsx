"use client"

// Reações do post, como só a escola vê: quantas de cada e quem reagiu (nome, reação e quando).
// Tocar numa reação filtra a lista de pessoas por ela.
import { useId, useState } from "react"
import { SmilePlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { REACOES, type InteracoesDoPost, type Reacao } from "@/lib/feed/tipos"
import { NOME_DA_REACAO, plural, quandoFoi, reacoesEmOrdem } from "./regras"

const POR_VEZ = 20

export function ReacoesDoPost({
  reacoes,
  permitidas,
  agora,
}: {
  reacoes: InteracoesDoPost["reacoes"]
  /** false: o post foi publicado sem reações */
  permitidas: boolean
  agora: Date
}) {
  const id = useId()
  const [filtro, setFiltro] = useState<Reacao | null>(null)
  const [limite, setLimite] = useState(POR_VEZ)
  const emOrdem = reacoesEmOrdem(reacoes.contagem)
  const pessoas = filtro ? reacoes.pessoas.filter((p) => p.reacao === filtro) : reacoes.pessoas

  return (
    <section aria-labelledby={`${id}-titulo`} className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`${id}-titulo`} className="text-sm font-semibold">
          Reações
        </h3>
        {permitidas && reacoes.total > 0 && (
          <span className="text-xs text-muted-foreground">{plural(reacoes.total, "reação", "reações")}</span>
        )}
      </div>

      {!permitidas ? (
        <p className="rounded-lg border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
          Este post foi publicado sem reações.
        </p>
      ) : reacoes.total === 0 ? (
        <div className="flex items-center gap-3 rounded-lg border border-dashed px-4 py-5 text-sm text-muted-foreground">
          <SmilePlus aria-hidden="true" className="size-5 shrink-0" />
          <p>Nenhuma reação ainda. Quando as famílias reagirem, você vê aqui quem reagiu e como.</p>
        </div>
      ) : (
        <>
          <div role="group" aria-label="Filtrar pela reação" className="flex flex-wrap gap-1.5">
            {emOrdem.map((r) => {
              const ativa = filtro === r.reacao
              return (
                <button
                  key={r.reacao}
                  type="button"
                  aria-pressed={ativa}
                  aria-label={`${NOME_DA_REACAO[r.reacao]}: ${r.total}`}
                  onClick={() => {
                    setFiltro(ativa ? null : r.reacao)
                    setLimite(POR_VEZ)
                  }}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                    ativa ? "border-brand-300 bg-brand-50 text-brand-900" : "bg-background hover:bg-muted",
                  )}
                >
                  <span aria-hidden="true">{r.emoji}</span>
                  <span className="font-semibold tabular-nums">{r.total}</span>
                </button>
              )
            })}
          </div>
          <ul aria-label="Quem reagiu" className="divide-y rounded-lg border">
            {pessoas.slice(0, limite).map((p, i) => (
              <li key={`${p.nome}-${p.em}-${i}`} className="flex items-center gap-3 px-3 py-2">
                <span role="img" aria-label={NOME_DA_REACAO[p.reacao]} className="text-lg leading-none">
                  {REACOES[p.reacao]}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.nome}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{quandoFoi(p.em, agora)}</span>
              </li>
            ))}
          </ul>
          {pessoas.length > limite && (
            <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => setLimite((l) => l + POR_VEZ)}>
              Mostrar mais {Math.min(POR_VEZ, pessoas.length - limite)} · faltam {pessoas.length - limite}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
