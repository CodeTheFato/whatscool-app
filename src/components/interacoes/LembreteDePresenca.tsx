"use client"

// "Lembrar quem não respondeu": confirma antes, manda POST .../lembrete-presenca e mostra o que
// aconteceu. Um lembrete por post a cada 24 horas: o botão fica desligado e diz quando foi o
// último e quando o próximo pode sair (ultimoLembreteEm e proximoLembreteEm da API).
import { useEffect, useRef, useState } from "react"
import { AlertTriangle, BellRing, CheckCircle2, Clock, Info, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { MotivoSemLembrete, OrigemDoPost, ResumoDePresenca } from "@/lib/feed/tipos"
import { estadoDoLembrete, plural, resultadoDoLembrete } from "./regras"

type Resultado = { tom: "sucesso" | "info" | "aviso"; texto: string }

const TOM: Record<Resultado["tom"], { icone: typeof Info; classe: string }> = {
  sucesso: { icone: CheckCircle2, classe: "border-success-200 bg-success-50 text-success-900" },
  info: { icone: Info, classe: "border-info-200 bg-info-50 text-info-900" },
  aviso: { icone: AlertTriangle, classe: "border-warning-200 bg-warning-50 text-warning-900" },
}

export function useLembreteDePresenca({
  origem,
  id,
  presenca,
  agora,
  onEnviado,
}: {
  origem: OrigemDoPost
  id: string
  presenca: ResumoDePresenca
  agora: Date
  /** Depois do envio (ou da recusa), para a tela buscar o último lembrete de novo */
  onEnviado: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const areaDoResultado = useRef<HTMLDivElement>(null)
  const estado = estadoDoLembrete(presenca, agora)

  // O resultado aparece embaixo dos botões: no painel estreito ele pode ficar fora da tela
  useEffect(() => {
    if (resultado) areaDoResultado.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [resultado])
  const pendentes = presenca.totais.semResposta

  async function enviar() {
    setEnviando(true)
    try {
      const resposta = await fetch(`/api/feed/${origem}/${encodeURIComponent(id)}/lembrete-presenca`, { method: "POST" })
      const corpo = await resposta.json().catch(() => null)
      if (!resposta.ok) {
        const mensagem = (corpo && typeof corpo.error === "string" && corpo.error) || "Não foi possível enviar o lembrete. Tente de novo."
        setResultado({ tom: "aviso", texto: mensagem })
      } else {
        const enviados = typeof corpo?.enviados === "number" ? corpo.enviados : 0
        const motivo = typeof corpo?.motivo === "string" ? (corpo.motivo as MotivoSemLembrete) : null
        setResultado({ tom: enviados > 0 ? "sucesso" : "info", texto: resultadoDoLembrete({ enviados, motivo }) })
      }
      onEnviado()
    } catch {
      setResultado({ tom: "aviso", texto: "Sem conexão com o servidor. Confira a internet e tente de novo." })
    } finally {
      setEnviando(false)
      setAberto(false)
    }
  }

  const botao = (
    <Button type="button" size="sm" onClick={() => setAberto(true)} disabled={!estado.podeEnviar || enviando}>
      {enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <BellRing aria-hidden="true" />}
      Lembrar quem não respondeu
    </Button>
  )

  const IconeDoResultado = resultado ? TOM[resultado.tom].icone : null
  const situacao = (
    <div className="space-y-2">
      {/* Sempre na tela (vazia até o envio), para o leitor de tela anunciar o resultado */}
      <div ref={areaDoResultado} role="status" aria-live="polite">
        {resultado && (
          <div className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-sm", TOM[resultado.tom].classe)}>
            {IconeDoResultado && <IconeDoResultado aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
            <p>{resultado.texto}</p>
          </div>
        )}
      </div>
      {estado.aviso && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Clock aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {estado.aviso}
        </p>
      )}
    </div>
  )

  const dialogo = (
    <Dialog open={aberto} onOpenChange={(v) => !enviando && setAberto(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Lembrar quem não respondeu?</DialogTitle>
          <DialogDescription>
            {plural(pendentes, "aluno ainda está", "alunos ainda estão")} sem resposta. Os responsáveis de cada um com celular
            cadastrado recebem uma mensagem no WhatsApp pedindo a resposta, uma por número.
          </DialogDescription>
        </DialogHeader>
        <p className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          Dá para mandar um lembrete por post a cada 24 horas. Quem já respondeu não recebe nada.
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setAberto(false)} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="button" onClick={enviar} disabled={enviando}>
            {enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <BellRing aria-hidden="true" />}
            {enviando ? "Enviando…" : "Enviar lembrete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return { botao, situacao, dialogo }
}
