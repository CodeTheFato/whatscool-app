"use client"

import { formatarData } from "@/lib/utils/datas"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2, Mail, School, Smartphone } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { maskPhone } from "@/lib/utils/masks"

interface Props {
  nome: string
  escola: string
  celular: string | null
  email: string | null
  aceiteEm: string | null
}

// Conta do responsável: dados de contato e troca de celular confirmada por código no número novo
export function MinhaConta({ nome, escola, celular, email, aceiteEm }: Props) {
  const router = useRouter()
  const [trocando, setTrocando] = useState(false)
  const [novo, setNovo] = useState("")
  const [pedido, setPedido] = useState<{ pedidoId: string; contato: string } | null>(null)
  const [codigo, setCodigo] = useState("")
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function pedirCodigo(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setCarregando(true)
    try {
      const resposta = await fetch("/api/acesso/celular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ celular: novo }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) throw new Error(dados.error || "Não foi possível enviar o código")
      setPedido(dados)
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar o código")
    } finally {
      setCarregando(false)
    }
  }

  async function confirmar(e: React.FormEvent) {
    e.preventDefault()
    if (!pedido) return
    setErro(null)
    setCarregando(true)
    try {
      const resposta = await fetch("/api/acesso/celular/confirmar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedidoId: pedido.pedidoId, codigo }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) throw new Error(dados.error || "Código incorreto")
      toast.success(`Celular trocado para ${dados.celular}. Os avisos da escola chegam nele a partir de agora.`)
      setTrocando(false)
      setPedido(null)
      setNovo("")
      setCodigo("")
      router.refresh()
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Código incorreto")
    } finally {
      setCarregando(false)
    }
  }

  return (
    <main className="max-w-2xl space-y-6">
      <div>
        <h1 className="mb-2 text-3xl font-bold">Minha conta</h1>
        <p className="text-muted-foreground">Os seus dados de contato com a escola.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{nome}</CardTitle>
          <CardDescription className="flex items-center gap-2"><School className="h-4 w-4" /> {escola}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Smartphone className="mt-0.5 h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Celular (WhatsApp)</p>
                <p className="text-sm text-muted-foreground" data-testid="celular-atual">{celular ?? "Nenhum cadastrado"}</p>
                <p className="text-xs text-muted-foreground">Os avisos e o código para entrar chegam por aqui.</p>
              </div>
            </div>
            {!trocando && (
              <Button variant="outline" size="sm" onClick={() => setTrocando(true)}>Trocar celular</Button>
            )}
          </div>

          {trocando && (
            <div className="rounded-lg border bg-muted/30 p-4">
              {!pedido ? (
                <form onSubmit={pedirCodigo} className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="novo-celular">Celular novo com DDD</Label>
                    <Input
                      id="novo-celular"
                      inputMode="tel"
                      placeholder="(11) 98765-4321"
                      value={novo}
                      onChange={(e) => setNovo(maskPhone(e.target.value))}
                      required
                    />
                    <p className="text-xs text-muted-foreground">Vamos mandar um código pelo WhatsApp para o número novo.</p>
                  </div>
                  {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={carregando}>
                      {carregando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Enviar código
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setTrocando(false); setErro(null) }}>Cancelar</Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={confirmar} className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="codigo-troca">Código enviado para {pedido.contato}</Label>
                    <Input
                      id="codigo-troca"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      className="tracking-[0.4em]"
                      value={codigo}
                      onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      autoFocus
                      required
                    />
                    <p className="text-xs text-muted-foreground">O número antigo recebe um aviso da troca.</p>
                  </div>
                  {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={carregando || codigo.length !== 6}>
                      {carregando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Confirmar troca
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setPedido(null); setCodigo(""); setErro(null) }}>Voltar</Button>
                  </div>
                </form>
              )}
            </div>
          )}

          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm font-medium">E-mail</p>
              <p className="text-sm text-muted-foreground">{email ?? "Nenhum cadastrado"}</p>
              <p className="text-xs text-muted-foreground">Para trocar o e-mail, fale com a secretaria da escola.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Privacidade</CardTitle>
          <CardDescription>
            {aceiteEm ? `Você aceitou os termos em ${formatarData(aceiteEm)}.` : "Termos ainda não aceitos."}{" "}
            <Link href="/termos" className="text-primary underline">Termos de uso</Link> ·{" "}
            <Link href="/privacidade" className="text-primary underline">Política de privacidade</Link>
          </CardDescription>
        </CardHeader>
      </Card>
    </main>
  )
}
