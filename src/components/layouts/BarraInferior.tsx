"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSidebar } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import { useNavegacao } from "@/components/navegacao/contexto"
import { BARRA_INFERIOR, DESCRICAO_DO_CONTADOR, INICIO_DO_PAPEL, type ItemDaBarraInferior } from "@/components/navegacao/menus"
import { hrefAtivo, numeroDoContador } from "@/components/navegacao/rotas"
import type { LucideIcon } from "lucide-react"

const ESTILO_DO_ITEM = cn(
  "group flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium text-muted-foreground",
  "outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
  "data-[ativo=true]:text-brand-700",
)

function ConteudoDoItem({ icone: Icone, titulo, total }: { icone: LucideIcon; titulo: string; total: number }) {
  return (
    <>
      <span className="relative flex h-7 w-14 items-center justify-center rounded-full transition-colors group-data-[ativo=true]:bg-brand-50">
        <Icone className="size-5 group-data-[ativo=true]:text-brand-600" aria-hidden="true" />
        {total > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-danger-foreground ring-2 ring-background"
          >
            {numeroDoContador(total)}
          </span>
        )}
      </span>
      <span className="max-w-full truncate px-0.5">{titulo}</span>
    </>
  )
}

// Barra de navegação fixa no pé da tela do celular (abaixo de md), para responsável e professor.
// Os itens vêm de BARRA_INFERIOR (src/components/navegacao/menus.ts).
export default function BarraInferior() {
  const pathname = usePathname()
  const { usuario, contadores } = useNavegacao()
  const { isMobile, openMobile, setOpenMobile } = useSidebar()
  const itens: ItemDaBarraInferior[] | undefined = BARRA_INFERIOR[usuario.papel]
  if (!itens?.length) return null

  const links = itens.flatMap((item) => (item.tipo === "mais" ? [] : [item]))
  const ativo = hrefAtivo(
    pathname,
    links.map((item) => item.href),
    INICIO_DO_PAPEL[usuario.papel],
  )

  return (
    <nav
      aria-label="Navegação principal"
      // A bolha do chat já sobe quando há uma barra fixa no pé da tela (veja ChatWidgetBubble).
      // A marca só vale no celular: no computador esta barra some e a bolha fica no canto.
      data-sticky-footer={isMobile ? "" : undefined}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_12px_rgb(0_0_0/0.04)] backdrop-blur supports-[backdrop-filter]:bg-background/85 md:hidden"
    >
      <ul
        className="mx-auto grid h-16 max-w-lg px-1"
        style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}
      >
        {itens.map((item) => {
          if (item.tipo === "mais") {
            // Fora das telas da barra (Turmas, Alunos...), o "Mais" fica marcado
            const marcado = ativo === null
            return (
              <li key="mais" className="p-1">
                <button
                  type="button"
                  onClick={() => setOpenMobile(true)}
                  aria-haspopup="dialog"
                  aria-expanded={openMobile}
                  aria-label="Mais: abrir o menu completo"
                  data-ativo={marcado}
                  className={ESTILO_DO_ITEM}
                >
                  <ConteudoDoItem icone={item.icone} titulo={item.titulo} total={0} />
                </button>
              </li>
            )
          }

          const estaAtivo = item.href === ativo
          const total = item.contador ? (contadores?.[item.contador] ?? 0) : 0
          const descricao = item.contador && total > 0 ? DESCRICAO_DO_CONTADOR[item.contador](total) : null
          return (
            <li key={item.href} className="p-1">
              <Link
                href={item.href}
                aria-current={estaAtivo ? "page" : undefined}
                // Com contador, o nome acessível diz o número por extenso ("Conversas, 1 não lida")
                aria-label={descricao ? `${item.titulo}, ${descricao}` : undefined}
                data-ativo={estaAtivo}
                className={ESTILO_DO_ITEM}
              >
                <ConteudoDoItem icone={item.icone} titulo={item.titulo} total={total} />
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
