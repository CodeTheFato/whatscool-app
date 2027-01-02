import {
  EsqueletoDeCabecalho,
  EsqueletoDeCartoes,
  EsqueletoDeFiltros,
  EsqueletoDeLista,
  EsqueletoDeTela,
} from "@/components/ui/esqueletos"
import { Skeleton } from "@/components/ui/skeleton"

export default function Loading() {
  return (
    <EsqueletoDeTela rotulo="Carregando os convites…">
      <EsqueletoDeCabecalho acoes={1} />
      <EsqueletoDeCartoes quantidade={4} compacto />
      {/* "O que cada pessoa recebe": dois exemplos de mensagem lado a lado */}
      <div aria-hidden="true" className="space-y-4 rounded-xl border bg-card p-6 shadow-sm">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3 w-96 max-w-full" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-32 rounded-lg" />
          <Skeleton className="h-32 rounded-lg" />
        </div>
      </div>
      <EsqueletoDeFiltros filtros={3} />
      <EsqueletoDeLista linhas={6} comAvatar={false} />
    </EsqueletoDeTela>
  )
}
