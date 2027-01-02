import { EsqueletoDeCabecalho, EsqueletoDeTabela, EsqueletoDeTela } from "@/components/ui/esqueletos"

export default function Loading() {
  return (
    <EsqueletoDeTela rotulo="Carregando as turmas…">
      <EsqueletoDeCabecalho />
      <EsqueletoDeTabela linhas={4} colunas={6} comFiltros comSelecao />
    </EsqueletoDeTela>
  )
}
