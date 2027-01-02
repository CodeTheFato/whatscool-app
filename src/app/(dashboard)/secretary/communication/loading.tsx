import { EsqueletoDeCabecalho, EsqueletoDeCaixaDeEntrada, EsqueletoDeTela } from "@/components/ui/esqueletos"

export default function Loading() {
  return (
    <EsqueletoDeTela rotulo="Carregando os comunicados…" className="container mx-auto max-w-7xl px-4 py-8">
      <EsqueletoDeCabecalho comIcone acoes={1} />
      <EsqueletoDeCaixaDeEntrada itens={3} />
    </EsqueletoDeTela>
  )
}
