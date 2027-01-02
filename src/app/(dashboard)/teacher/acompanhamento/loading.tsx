import { EsqueletoDeCabecalho, EsqueletoDeTabela, EsqueletoDeTela } from "@/components/ui/esqueletos"

export default function Loading() {
  return (
    <EsqueletoDeTela rotulo="Carregando o acompanhamento…" className="mx-auto max-w-7xl">
      <EsqueletoDeCabecalho acoes={1} />
      <EsqueletoDeTabela linhas={6} colunas={4} />
    </EsqueletoDeTela>
  )
}
