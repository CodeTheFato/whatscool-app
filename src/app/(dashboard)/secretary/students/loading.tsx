import {
  EsqueletoDeCabecalho,
  EsqueletoDeCartoes,
  EsqueletoDeFiltros,
  EsqueletoDeTabela,
  EsqueletoDeTela,
} from "@/components/ui/esqueletos"

export default function Loading() {
  return (
    <EsqueletoDeTela rotulo="Carregando os alunos…">
      <EsqueletoDeCabecalho acoes={2} />
      <EsqueletoDeCartoes quantidade={3} compacto />
      <EsqueletoDeFiltros filtros={2} />
      <EsqueletoDeTabela linhas={8} colunas={6} comSelecao />
    </EsqueletoDeTela>
  )
}
