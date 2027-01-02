import { NOME_DO_PRODUTO } from "@/lib/marca"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { RelatorioDaEscola } from "@/components/uso-ia/RelatorioDaEscola"
import { getRelatorioDeIA } from "@/lib/queries/uso-ia"

// Uso de IA da escola para a secretaria: usos contra a cota, por pessoa e por mês. Sem custo em dólar.
export const dynamic = "force-dynamic"

export default async function UsoDeIADaSecretariaPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")

  const relatorio = await getRelatorioDeIA(session.user.schoolId)
  if (!relatorio) redirect("/secretary")

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Uso de IA</h1>
        <p className="text-muted-foreground">
          Quanto a escola usou do assistente e do gerador de lição neste mês. Para mudar a cota, fale com o {NOME_DO_PRODUTO}.
        </p>
      </div>
      <RelatorioDaEscola relatorio={relatorio} />
    </main>
  )
}
