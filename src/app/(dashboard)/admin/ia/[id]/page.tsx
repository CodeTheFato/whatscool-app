import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ConfiguracaoDaIA } from "@/components/uso-ia/ConfiguracaoDaIA"
import { RelatorioDaEscola } from "@/components/uso-ia/RelatorioDaEscola"
import { getRelatorioDeIA } from "@/lib/queries/uso-ia"
import { cotacaoDoDolar } from "@/lib/uso-ia/regras"

export const dynamic = "force-dynamic"

export default async function UsoDeIADaEscolaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const relatorio = await getRelatorioDeIA(id)
  if (!relatorio) notFound()

  return (
    <main className="space-y-6">
      <div className="flex items-center gap-4">
        <Button asChild variant="ghost" size="icon">
          <Link href="/admin/ia" aria-label="Voltar para o uso de IA">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold mb-1">{relatorio.escola.nome}</h1>
          <p className="text-muted-foreground">Uso de IA da escola</p>
        </div>
      </div>

      <ConfiguracaoDaIA schoolId={id} />
      <RelatorioDaEscola relatorio={relatorio} comCusto cotacao={cotacaoDoDolar()} />
    </main>
  )
}
