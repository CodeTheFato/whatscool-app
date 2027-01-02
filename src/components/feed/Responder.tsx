"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Lock, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { responderComunicado } from "./api"
import { primeiroNome } from "./formatacao"

const LIMITE = 2000

interface ResponderProps {
  aberto: boolean
  aoMudarAberto: (aberto: boolean) => void
  comunicadoId: string
  titulo: string
  autor: string
}

// Responder a um comunicado: o mesmo fluxo da Comunicação (POST /api/announcements/<id>/reply),
// que abre ou continua uma conversa privada com quem publicou. No celular, sobe do pé da tela.
export function Responder({ aberto, aoMudarAberto, comunicadoId, titulo, autor }: ResponderProps) {
  const router = useRouter()
  const [texto, setTexto] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const vazio = !texto.trim()

  const enviar = async (evento?: { preventDefault: () => void }) => {
    evento?.preventDefault()
    if (vazio || enviando) return
    setEnviando(true)
    setErro(null)
    try {
      await responderComunicado(comunicadoId, texto.trim())
      setTexto("")
      aoMudarAberto(false)
      toast.success("Resposta enviada", {
        description: `A conversa com ${primeiroNome(autor)} fica em Conversas.`,
        action: { label: "Abrir", onClick: () => router.push("/parents/messages") },
      })
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar a resposta. Tente de novo.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Sheet open={aberto} onOpenChange={aoMudarAberto}>
      <SheetContent side="bottom" className="mx-auto w-full max-w-xl gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)] sm:bottom-6 sm:rounded-2xl sm:border">
        <form onSubmit={enviar}>
          <SheetHeader className="px-5 pt-5 pb-3">
            <SheetTitle>Responder à escola</SheetTitle>
            <SheetDescription className="line-clamp-2">
              Sobre “{titulo}”. Só {primeiroNome(autor)} e a equipe da escola veem a resposta.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-2 px-5">
            <label htmlFor={`resposta-${comunicadoId}`} className="sr-only">
              Sua resposta
            </label>
            <Textarea
              id={`resposta-${comunicadoId}`}
              value={texto}
              onChange={(e) => setTexto(e.target.value.slice(0, LIMITE))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void enviar(e)
              }}
              placeholder="Escreva sua resposta…"
              autoFocus
              rows={4}
              disabled={enviando}
              aria-invalid={erro ? true : undefined}
              aria-describedby={erro ? `erro-resposta-${comunicadoId}` : undefined}
              className="min-h-28 resize-none text-base md:text-sm"
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Lock className="size-3" aria-hidden="true" />
                Conversa privada
              </span>
              <span className="tabular-nums">
                {texto.length}/{LIMITE}
              </span>
            </div>
            {erro && (
              <p id={`erro-resposta-${comunicadoId}`} role="alert" className="text-sm font-medium text-danger-700">
                {erro}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2 px-5 py-4">
            <Button type="button" variant="ghost" onClick={() => aoMudarAberto(false)} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={vazio || enviando} className="bg-brand text-brand-foreground hover:bg-brand-700">
              {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
              Enviar
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
