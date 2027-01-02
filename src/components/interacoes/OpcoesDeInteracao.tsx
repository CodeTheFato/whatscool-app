"use client"

// Seção "Interações" dos formulários de publicar (comunicado, lição, recado, evento): aceitar
// reações e pedir confirmação de presença, com um prazo opcional. O formulário guarda os valores
// e manda para a API com prazoParaAPI (regras.ts).
import { useId, useMemo } from "react"
import { CalendarCheck, SmilePlus } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { REACOES } from "@/lib/feed/tipos"
import { ajudaDoPrazo, hojeEmSaoPaulo, type CampoDoPrazo } from "./regras"

interface OpcoesDeInteracaoProps {
  permiteReacoes: boolean
  onPermiteReacoesChange: (valor: boolean) => void
  pedePresenca: boolean
  onPedePresencaChange: (valor: boolean) => void
  prazo: CampoDoPrazo
  onPrazoChange: (prazo: CampoDoPrazo) => void
  /** Presença só em evento (atividade) ou comunicado. Lição e recado: só reações. */
  podePedirPresenca?: boolean
  /** Dia do evento (AAAA-MM-DD): sem prazo, a presença vale até o fim desse dia */
  diaDoEvento?: string | null
  erroDoPrazo?: string | null
  className?: string
}

const EMOJIS = Object.values(REACOES).join(" ")

function Opcao({
  id,
  icone: Icone,
  titulo,
  descricao,
  ligada,
  onChange,
  children,
}: {
  id: string
  icone: typeof SmilePlus
  titulo: string
  descricao: string
  ligada: boolean
  onChange: (valor: boolean) => void
  children?: React.ReactNode
}) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <Icone aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", ligada ? "text-brand-600" : "text-muted-foreground")} />
          <div className="min-w-0 space-y-1">
            <Label htmlFor={id} className="text-sm font-medium">
              {titulo}
            </Label>
            <p id={`${id}-descricao`} className="text-xs text-muted-foreground">
              {descricao}
            </p>
          </div>
        </div>
        <Switch id={id} checked={ligada} onCheckedChange={onChange} aria-describedby={`${id}-descricao`} className="mt-0.5" />
      </div>
      {children}
    </div>
  )
}

export function OpcoesDeInteracao({
  permiteReacoes,
  onPermiteReacoesChange,
  pedePresenca,
  onPedePresencaChange,
  prazo,
  onPrazoChange,
  podePedirPresenca = true,
  diaDoEvento,
  erroDoPrazo,
  className,
}: OpcoesDeInteracaoProps) {
  const id = useId()
  // O formulário só abre no navegador (dentro de um painel lateral): sem risco de hidratação
  const hoje = useMemo(() => hojeEmSaoPaulo(new Date()), [])
  const ajuda = ajudaDoPrazo(prazo, diaDoEvento)

  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Interações</legend>
      <div className="divide-y">
        <Opcao
          id={`${id}-reacoes`}
          icone={SmilePlus}
          titulo="Permitir reações"
          descricao={`As famílias reagem com ${EMOJIS}. Só a escola vê quem reagiu.`}
          ligada={permiteReacoes}
          onChange={onPermiteReacoesChange}
        />
        {podePedirPresenca && (
          <Opcao
            id={`${id}-presenca`}
            icone={CalendarCheck}
            titulo="Pedir confirmação de presença"
            descricao="Cada família diz se o aluno vai e quantas pessoas vão com ele."
            ligada={pedePresenca}
            onChange={onPedePresencaChange}
          >
            {pedePresenca && (
              <div className="mt-3 ml-6.5 space-y-2 rounded-lg border bg-muted/40 p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={`${id}-prazo-dia`} className="text-xs">
                      Prazo para responder <span className="font-normal text-muted-foreground">(opcional)</span>
                    </Label>
                    <Input
                      id={`${id}-prazo-dia`}
                      type="date"
                      min={hoje}
                      max={diaDoEvento ?? undefined}
                      value={prazo.data}
                      onChange={(e) => onPrazoChange({ data: e.target.value, hora: e.target.value ? prazo.hora : "" })}
                      aria-invalid={erroDoPrazo ? true : undefined}
                      aria-describedby={`${id}-prazo-ajuda${erroDoPrazo ? ` ${id}-prazo-erro` : ""}`}
                      className="h-9 bg-background"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`${id}-prazo-hora`} className="text-xs">
                      Horário
                    </Label>
                    <Input
                      id={`${id}-prazo-hora`}
                      type="time"
                      value={prazo.hora}
                      disabled={!prazo.data}
                      onChange={(e) => onPrazoChange({ ...prazo, hora: e.target.value })}
                      aria-describedby={`${id}-prazo-ajuda`}
                      className="h-9 bg-background"
                    />
                  </div>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <p id={`${id}-prazo-ajuda`} className="text-xs text-muted-foreground">
                    {ajuda}
                  </p>
                  {prazo.data && (
                    <button
                      type="button"
                      onClick={() => onPrazoChange({ data: "", hora: "" })}
                      className="shrink-0 text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
                    >
                      Tirar o prazo
                    </button>
                  )}
                </div>
                {erroDoPrazo && (
                  <p id={`${id}-prazo-erro`} role="alert" className="text-xs font-medium text-danger-700">
                    {erroDoPrazo}
                  </p>
                )}
              </div>
            )}
          </Opcao>
        )}
      </div>
    </fieldset>
  )
}
