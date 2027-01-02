"use client"
import { NOME_DO_PRODUTO } from "@/lib/marca"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"

const TAMANHO_MINIMO = 8
const INICIO_POR_PAPEL: Record<string, string> = { ADMIN: "/admin", SECRETARY: "/secretary", TEACHER: "/teacher", PARENT: "/parents" }

// Cria a senha pelo convite da equipe (modo "convite", com aceite dos termos) ou pelo link de senha nova.
// Depois entra sozinho, sem pedir o e-mail de novo.
export function CriarSenha({ token, modo, email }: { token: string; modo: "convite" | "nova-senha"; email?: string | null }) {
  const router = useRouter()
  const [senha, setSenha] = useState("")
  const [confirmacao, setConfirmacao] = useState("")
  const [aceitou, setAceitou] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    if (senha.length < TAMANHO_MINIMO) return setErro(`A senha precisa ter pelo menos ${TAMANHO_MINIMO} caracteres.`)
    if (senha !== confirmacao) return setErro("As duas senhas não são iguais.")
    if (modo === "convite" && !aceitou) return setErro("Aceite os termos de uso para continuar.")

    setCarregando(true)
    try {
      const resposta = await fetch(modo === "convite" ? "/api/acesso/convite" : "/api/acesso/senha/redefinir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, senha, aceitouTermos: aceitou }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) throw new Error(dados.error || "Não foi possível salvar a senha")

      const entrou = await signIn("credentials", { email: dados.email, password: senha, schoolId: dados.schoolId ?? "", redirect: false })
      if (entrou?.error) {
        toast.success("Senha criada. Entre com o seu e-mail e a senha nova.")
        router.push("/login")
        return
      }
      const sessao = await fetch("/api/auth/session").then((r) => r.json())
      toast.success(modo === "convite" ? `Tudo pronto! Bem-vindo(a) ao ${NOME_DO_PRODUTO}.` : "Senha nova salva.")
      router.push(INICIO_POR_PAPEL[sessao?.user?.role] ?? "/login")
      router.refresh()
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar a senha")
      setCarregando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      {email && (
        <div className="space-y-2">
          <Label htmlFor="email-convite">E-mail para entrar</Label>
          <Input id="email-convite" value={email} readOnly disabled className="h-11" />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="password">Senha</Label>
        <Input id="password" type="password" autoComplete="new-password" className="h-11" value={senha} onChange={(e) => setSenha(e.target.value)} required />
        <p className="text-xs text-muted-foreground">Pelo menos {TAMANHO_MINIMO} caracteres.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Repita a senha</Label>
        <Input id="confirmPassword" type="password" autoComplete="new-password" className="h-11" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} required />
      </div>
      {modo === "convite" && (
        <div className="flex items-start gap-3">
          <Checkbox id="aceite-termos" checked={aceitou} onCheckedChange={(v) => setAceitou(v === true)} className="mt-0.5" />
          <Label htmlFor="aceite-termos" className="text-sm font-normal leading-snug">
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className="text-primary underline">termos de uso</Link> e a{" "}
            <Link href="/privacidade" target="_blank" className="text-primary underline">política de privacidade</Link>.
          </Label>
        </div>
      )}
      {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
      <Button type="submit" className="w-full h-11" disabled={carregando}>
        {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : modo === "convite" ? "Criar senha e entrar" : "Salvar senha nova"}
      </Button>
    </form>
  )
}
