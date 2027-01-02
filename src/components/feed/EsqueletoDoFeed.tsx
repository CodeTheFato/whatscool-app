// Esqueletos do feed: cartões cinza no formato do CartaoDoPost (decorativos; quem usa diz "Carregando").
import { Skeleton } from "@/components/ui/skeleton"
import { EsqueletoDeTela } from "@/components/ui/esqueletos"
import { cn } from "@/lib/utils"

// Larguras fixas (e não aleatórias): o HTML do servidor e o do navegador precisam ser iguais
const TITULOS = ["w-3/4", "w-2/3", "w-4/5"]

export function EsqueletoDeCartao({ indice = 0, className }: { indice?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("rounded-2xl border bg-card", className)}>
      <div className="p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="h-3 w-10" />
        </div>
        <Skeleton className="mt-4 h-5 w-24 rounded-full" />
        <Skeleton className={cn("mt-3 h-5", TITULOS[indice % TITULOS.length])} />
        <div className="mt-3 space-y-2">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-11/12" />
          <Skeleton className="h-3.5 w-3/5" />
        </div>
      </div>
      <div className="flex items-center gap-3 border-t px-4 py-3">
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="ml-auto h-6 w-24 rounded-full" />
      </div>
    </div>
  )
}

export function EsqueletoDeCartoes({ quantidade = 2, className }: { quantidade?: number; className?: string }) {
  return (
    <div className={cn("space-y-3", className)}>
      {Array.from({ length: quantidade }, (_, i) => (
        <EsqueletoDeCartao key={i} indice={i} />
      ))}
    </div>
  )
}

/** A tela do feed inteira carregando (loading.tsx) */
export function EsqueletoDoFeed() {
  return (
    <EsqueletoDeTela rotulo="Carregando o feed…" className="mx-auto w-full max-w-[640px] space-y-5 lg:max-w-[992px]">
      <div aria-hidden="true" className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="space-y-5">
          <div className="space-y-2">
            <Skeleton className="h-7 w-52" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-36 w-full rounded-2xl lg:hidden" />
          <div className="flex gap-2 overflow-hidden">
            {["w-20", "w-32", "w-24", "w-24", "w-24"].map((largura, i) => (
              <Skeleton key={i} className={cn("h-9 shrink-0 rounded-full", largura)} />
            ))}
          </div>
          <EsqueletoDeCartoes quantidade={3} />
        </div>
        <div className="hidden space-y-4 lg:block">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      </div>
    </EsqueletoDeTela>
  )
}

/** A página de um post carregando */
export function EsqueletoDoPost() {
  return (
    <EsqueletoDeTela rotulo="Carregando o post…" className="mx-auto w-full max-w-[640px] space-y-4">
      <Skeleton aria-hidden="true" className="h-8 w-40 rounded-full" />
      <EsqueletoDeCartao />
    </EsqueletoDeTela>
  )
}
