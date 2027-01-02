import { cn } from "@/lib/utils"

// Bloco cinza que pulsa enquanto a tela carrega. Quem prefere menos movimento (ajuste do sistema) vê o bloco parado.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-muted animate-pulse rounded-md motion-reduce:animate-none", className)}
      {...props}
    />
  )
}

export { Skeleton }
