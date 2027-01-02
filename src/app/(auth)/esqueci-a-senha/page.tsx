"use client"

import { useState } from "react"
import Link from "next/link"
import { Loader2, MailCheck } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { CartaoDeAcesso } from "@/components/auth/CartaoDeAcesso"

export default function EsqueciASenhaPage() {
  const [email, setEmail] = useState("")
  const [enviado, setEnviado] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setCarregando(true)
    const resposta = await fetch("/api/acesso/senha/esqueci", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    })
    const dados = await resposta.json().catch(() => ({}))
    setCarregando(false)
    if (!resposta.ok) return setErro(dados.error || "Não foi possível enviar o link")
    setEnviado(true)
  }

  if (enviado) {
    return (
      <CartaoDeAcesso titulo="Confira o seu e-mail" subtitulo="Se houver uma conta com este endereço, enviamos um link para criar uma senha nova. Ele vale por 1 hora.">
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><MailCheck className="h-4 w-4 text-success-600" /> Não chegou? Olhe a caixa de spam.</p>
        <Link href="/login" className="mt-6 inline-block font-medium text-primary hover:underline">Voltar para a entrada</Link>
      </CartaoDeAcesso>
    )
  }

  return (
    <CartaoDeAcesso titulo="Esqueceu a senha?" subtitulo="Digite o e-mail da sua conta e enviamos um link para criar uma senha nova.">
      <form onSubmit={enviar} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" autoComplete="email" className="h-11" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
        <Button type="submit" className="w-full h-11" disabled={carregando}>
          {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar link"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Responsável não tem senha: entre pela aba &quot;Sou responsável&quot; com o celular.
        </p>
        <Link href="/login" className="block text-center text-sm text-primary hover:underline">Voltar para a entrada</Link>
      </form>
    </CartaoDeAcesso>
  )
}
