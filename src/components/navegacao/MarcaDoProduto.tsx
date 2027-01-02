import { NOME_DO_PRODUTO } from "@/lib/marca"
import { cn } from "@/lib/utils"

// Marca provisória até o logo novo chegar: a inicial do nome do produto na cor da marca.
// Trocar o logo é trocar só este componente.
export function MarcaDoProduto({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 select-none items-center justify-center rounded-lg bg-brand text-sm font-bold text-brand-foreground shadow-sm",
        className,
      )}
    >
      {NOME_DO_PRODUTO.charAt(0)}
    </span>
  )
}
