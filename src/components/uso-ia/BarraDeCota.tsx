import { PADROES } from "@/lib/uso-ia/regras"

/** Quanto da cota mensal já foi usado. Verde até 80%, âmbar até 99%, vermelho cheia. */
export function BarraDeCota({ porcentagem, rotulo }: { porcentagem: number; rotulo: string }) {
  const cor =
    porcentagem >= 100 ? "bg-danger-500" : porcentagem >= PADROES.alertaEmPorcentagem ? "bg-warning-500" : "bg-success-500"
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={porcentagem}
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
    >
      <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.max(porcentagem, porcentagem > 0 ? 2 : 0)}%` }} />
    </div>
  )
}
