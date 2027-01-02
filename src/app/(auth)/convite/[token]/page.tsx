import { NOME_DO_PRODUTO } from "@/lib/marca"
import Link from "next/link"
import { ConviteService } from "@/lib/services/convite.service"
import { CartaoDeAcesso } from "@/components/auth/CartaoDeAcesso"
import { CriarSenha } from "@/components/auth/CriarSenha"
import { EntradaPorCodigo } from "@/components/auth/EntradaPorCodigo"

export const dynamic = "force-dynamic"
export const metadata = { title: `Convite · ${NOME_DO_PRODUTO}`, robots: { index: false } }

const PAPEIS: Record<string, string> = {
  ADMIN: "administrador(a) da plataforma",
  SECRETARY: "secretaria",
  TEACHER: "professor(a)",
}

// Link do convite (docs/domain/acesso.md). Equipe: cria a senha. Responsável: confirma o contato por código.
export default async function ConvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const convite = await ConviteService.abrir(token)

  if (!convite.valido) {
    return (
      <CartaoDeAcesso titulo="Este convite não vale mais" subtitulo="O link venceu (vale por 7 dias) ou já foi usado.">
        <div className="space-y-3 text-sm text-muted-foreground">
          <p>Se você já criou o seu acesso, é só entrar. Se não, peça um novo convite para a secretaria da escola.</p>
          <Link href="/login" className="inline-block font-medium text-primary hover:underline">Ir para a tela de entrada</Link>
        </div>
      </CartaoDeAcesso>
    )
  }

  if (convite.tipo === "CODIGO") {
    return (
      <CartaoDeAcesso
        titulo={`Olá, ${convite.nome.split(" ")[0]}!`}
        subtitulo={<>A <strong>{convite.escola}</strong> agora usa o {NOME_DO_PRODUTO} para os avisos, lições e eventos da escola.</>}
      >
        <EntradaPorCodigo convite={token} contatoDoConvite={convite.contatoMascarado} />
      </CartaoDeAcesso>
    )
  }

  if (convite.jaAtivo) {
    return (
      <CartaoDeAcesso titulo="Sua conta já está ativa" subtitulo={<>Entre com o e-mail <strong>{convite.email}</strong> e a sua senha.</>}>
        <Link href="/login" className="font-medium text-primary hover:underline">Ir para a tela de entrada</Link>
      </CartaoDeAcesso>
    )
  }

  return (
    <CartaoDeAcesso
      titulo={`Olá, ${convite.nome.split(" ")[0]}!`}
      subtitulo={<>A <strong>{convite.escola}</strong> convidou você como <strong>{PAPEIS[convite.papel] ?? "membro da equipe"}</strong>. Crie a sua senha para entrar.</>}
    >
      <CriarSenha token={token} modo="convite" email={convite.email} />
    </CartaoDeAcesso>
  )
}
