"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ChevronRight, Loader2, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { BarraDeCota } from "@/components/uso-ia/BarraDeCota"
import { numero } from "@/lib/uso-ia/regras"

interface Cota {
  ativa: boolean
  limite: number
  usos: number
  porcentagem: number
  mes: string
}

/** Admin da plataforma: liga ou desliga a IA da escola e muda a cota mensal. */
export function ConfiguracaoDaIA({ schoolId, comLinkParaRelatorio = false }: { schoolId: string; comLinkParaRelatorio?: boolean }) {
  const [cota, setCota] = useState<Cota | null>(null)
  const [limite, setLimite] = useState("")
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    fetch(`/api/schools/${schoolId}/ia`)
      .then((resposta) => (resposta.ok ? resposta.json() : Promise.reject(new Error())))
      .then((dados: Cota) => {
        if (!ativo) return
        setCota(dados)
        setLimite(String(dados.limite))
      })
      .catch(() => ativo && setErro("Não foi possível carregar a IA desta escola."))
    return () => {
      ativo = false
    }
  }, [schoolId])

  async function salvar(mudancas: { ativa?: boolean; limiteMensal?: number }) {
    setSalvando(true)
    setErro(null)
    try {
      const resposta = await fetch(`/api/schools/${schoolId}/ia`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mudancas),
      })
      const dados = await resposta.json().catch(() => null)
      if (!resposta.ok) throw new Error(dados?.error ?? "Não foi possível salvar.")
      setCota(dados)
      setLimite(String(dados.limite))
      toast.success(
        mudancas.ativa === undefined ? "Cota mensal salva" : mudancas.ativa ? "IA ligada para a escola" : "IA desligada para a escola",
      )
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível salvar.")
    } finally {
      setSalvando(false)
    }
  }

  const limiteDigitado = Number(limite)
  const limiteValido = limite.trim() !== "" && Number.isInteger(limiteDigitado) && limiteDigitado >= 0 && limiteDigitado <= 1_000_000

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Inteligência artificial
          </CardTitle>
          <CardDescription>Assistente e gerador de lição. A cota é contada em usos por mês.</CardDescription>
        </div>
        {comLinkParaRelatorio && (
          <Button asChild variant="ghost" size="sm">
            <Link href={`/admin/ia/${schoolId}`}>
              Ver uso
              <ChevronRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {!cota && !erro && <Skeleton className="h-24 w-full" />}
        {erro && (
          <p role="alert" className="text-sm text-danger-700">
            {erro}
          </p>
        )}
        {cota && (
          <>
            <div className="flex items-center justify-between gap-4 rounded-md border p-3">
              <Label htmlFor={`ia-ativa-${schoolId}`} className="flex flex-col items-start gap-1">
                <span>IA ligada</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Desligada, o assistente e o gerador de lição não respondem para ninguém da escola.
                </span>
              </Label>
              <Switch
                id={`ia-ativa-${schoolId}`}
                checked={cota.ativa}
                disabled={salvando}
                onCheckedChange={(ativa) => salvar({ ativa })}
              />
            </div>

            <div className="space-y-2">
              <p className="text-sm">
                <span className="font-semibold">{numero(cota.usos)}</span> de {numero(cota.limite)} usos em{" "}
                <span>{cota.mes}</span>
              </p>
              <BarraDeCota porcentagem={cota.porcentagem} rotulo={`${cota.porcentagem}% da cota do mês usada`} />
            </div>

            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(evento) => {
                evento.preventDefault()
                if (limiteValido) salvar({ limiteMensal: limiteDigitado })
              }}
            >
              <div className="space-y-1">
                <Label htmlFor={`ia-limite-${schoolId}`}>Cota mensal (usos)</Label>
                <Input
                  id={`ia-limite-${schoolId}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1_000_000}
                  step={1}
                  value={limite}
                  onChange={(evento) => setLimite(evento.target.value)}
                  className="w-40"
                />
              </div>
              <Button type="submit" variant="outline" disabled={salvando || !limiteValido || limiteDigitado === cota.limite}>
                {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar cota
              </Button>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  )
}
