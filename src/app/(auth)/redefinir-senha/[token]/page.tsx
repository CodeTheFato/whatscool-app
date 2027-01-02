import { NOME_DO_PRODUTO } from "@/lib/marca"
import Link from "next/link"
import { SenhaService } from "@/lib/services/senha.service"
import { CartaoDeAcesso } from "@/components/auth/CartaoDeAcesso"
import { CriarSenha } from "@/components/auth/CriarSenha"

export const dynamic = "force-dynamic"
export const metadata = { title: `Senha nova · ${NOME_DO_PRODUTO}`, robots: { index: false } }

export default async function RedefinirSenhaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const link = await SenhaService.conferirLink(token)
  if (!link.valido) {
    return (
      <CartaoDeAcesso titulo="Este link não vale mais" subtitulo="O link de senha nova vale por 1 hora e só funciona uma vez.">
        <Link href="/esqueci-a-senha" className="font-medium text-primary hover:underline">Pedir um link novo</Link>
      </CartaoDeAcesso>
    )
  }
  return (
    <CartaoDeAcesso titulo={`Olá, ${link.nome.split(" ")[0]}!`} subtitulo="Crie a sua senha nova. Ao salvar, você sai da conta nos outros aparelhos.">
      <CriarSenha token={token} modo="nova-senha" />
    </CartaoDeAcesso>
  )
}
