"use client"

import Link from "next/link"
import { Bell } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useNavegacao } from "@/components/navegacao/contexto"
import { numeroDoContador } from "@/components/navegacao/rotas"

// Sino com o total real de não lidos (item 9 do QA): conversas, comunicados e, para o responsável,
// lições e eventos. O número vem da mesma busca do menu (GET /api/menu/contadores).
export function SinoDeNotificacoes({ destino }: { destino: string }) {
  const { contadores } = useNavegacao()
  const total = contadores?.notificacoes ?? 0
  const rotulo = total > 0 ? `Notificações: ${total} não lidas` : "Notificações: nada novo"

  return (
    <Button variant="ghost" size="icon" className="relative size-9 rounded-full" asChild>
      <Link href={destino} aria-label={rotulo} title={rotulo}>
        <Bell className="size-5" aria-hidden="true" />
        {total > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-danger-foreground ring-2 ring-background"
          >
            {numeroDoContador(total)}
          </span>
        )}
      </Link>
    </Button>
  )
}
