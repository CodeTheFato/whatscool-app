"use client"

import { motion } from "motion/react"
import { LayoutList } from "lucide-react"
import type { TipoDoPost } from "@/lib/feed/tipos"
import { MOLA } from "@/lib/movimento"
import { cn } from "@/lib/utils"
import { iniciais } from "@/components/navegacao/rotas"
import { APARENCIA_DO_TIPO } from "./aparencia"
import { primeiroNome } from "./formatacao"
import { TIPOS_DO_FILTRO, type Filtro } from "./regras"

export interface FilhoDoFiltro {
  id: string
  nome: string
  turma: string | null
}

interface FiltrosDoFeedProps {
  filtro: Filtro
  filhos: FilhoDoFiltro[]
  aoMudar: (filtro: Filtro) => void
  className?: string
}

const ESTILO_DO_CHIP = cn(
  "relative inline-flex h-9 shrink-0 select-none items-center gap-1.5 rounded-full px-3.5 text-sm font-medium outline-none transition-colors",
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
)

function Chip({
  ativo,
  aoTocar,
  grupo,
  children,
  rotulo,
}: {
  ativo: boolean
  aoTocar: () => void
  grupo: string
  children: React.ReactNode
  rotulo?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      aria-label={rotulo}
      onClick={aoTocar}
      className={cn(ESTILO_DO_CHIP, ativo ? "text-background" : "border bg-card text-foreground/80 hover:bg-muted hover:text-foreground")}
    >
      {ativo && (
        <motion.span
          layoutId={`chip-${grupo}`}
          transition={MOLA.suave}
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-foreground"
        />
      )}
      <span className="relative flex items-center gap-1.5">{children}</span>
    </button>
  )
}

// Filtros do feed: tipo do post (um por vez) e, com mais de um filho, de qual filho.
// Rolam de lado no celular; o escolhido fica marcado com um fundo que desliza até ele.
export function FiltrosDoFeed({ filtro, filhos, aoMudar, className }: FiltrosDoFeedProps) {
  return (
    // A faixa rola de ponta a ponta da tela: quem usa tira a margem (-mx-4) e aqui dentro ela volta
    <div className={cn("overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      <div className="flex w-max items-center gap-2 px-4 py-0.5 md:px-6 lg:px-0">
        <div role="group" aria-label="Filtrar por tipo" className="flex items-center gap-2">
          <Chip grupo="tipo" ativo={filtro.tipo === null} aoTocar={() => aoMudar({ ...filtro, tipo: null })}>
            <LayoutList className="size-4" aria-hidden="true" />
            Tudo
          </Chip>
          {TIPOS_DO_FILTRO.map((tipo: TipoDoPost) => {
            const aparencia = APARENCIA_DO_TIPO[tipo]
            const Icone = aparencia.icone
            return (
              <Chip key={tipo} grupo="tipo" ativo={filtro.tipo === tipo} aoTocar={() => aoMudar({ ...filtro, tipo })}>
                <Icone className="size-4" aria-hidden="true" />
                {aparencia.plural}
              </Chip>
            )
          })}
        </div>
        {/* Em tela larga os filhos ficam no cartão "Seus filhos", ao lado */}
        {filhos.length > 1 && (
          <>
            <span className="mx-1 h-6 w-px shrink-0 bg-border lg:hidden" aria-hidden="true" />
            <div role="group" aria-label="Filtrar por filho" className="flex items-center gap-2 lg:hidden">
              {filhos.map((filho) => {
                const ativo = filtro.filho === filho.id
                const nome = primeiroNome(filho.nome)
                return (
                  <Chip
                    key={filho.id}
                    grupo="filho"
                    ativo={ativo}
                    rotulo={`Só de ${nome}`}
                    aoTocar={() => aoMudar({ ...filtro, filho: ativo ? null : filho.id })}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "-ml-1.5 flex size-6 items-center justify-center rounded-full text-[10px] font-semibold",
                        ativo ? "bg-background/20 text-background" : "bg-highlight-100 text-highlight-800",
                      )}
                    >
                      {iniciais(filho.nome)}
                    </span>
                    {nome}
                  </Chip>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
