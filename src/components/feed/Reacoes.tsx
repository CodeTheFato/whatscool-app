"use client"

import { useEffect, useRef, useState } from "react"
import { Popover } from "radix-ui"
import { AnimatePresence, motion } from "motion/react"
import { Heart, SmilePlus } from "lucide-react"
import { REACOES, type Reacao, type ReacoesDoPost } from "@/lib/feed/tipos"
import { CURVA, DURACAO, ESCALA_AO_TOCAR, MOLA } from "@/lib/movimento"
import { cn } from "@/lib/utils"
import { NumeroAnimado } from "./NumeroAnimado"
import { NOME_DA_REACAO, ORDEM_DAS_REACOES, reacaoDoToque, reacoesPrincipais } from "./regras"
import { plural } from "./formatacao"

const ESPERA_DO_TOQUE_LONGO_MS = 450
const ESPERA_PARA_ABRIR_NO_MOUSE_MS = 450
const ESPERA_PARA_FECHAR_NO_MOUSE_MS = 280

// Cor do rótulo quando a pessoa já reagiu
const COR_DA_REACAO: Record<Reacao, string> = {
  CORACAO: "text-danger-600",
  PALMAS: "text-warning-700",
  RISO: "text-warning-700",
  UAU: "text-warning-700",
  OBRIGADO: "text-brand-700",
}

type AbertoPor = "mouse" | "toque" | "botao"

interface BotaoDeReagirProps {
  reacoes: ReacoesDoPost
  /** Pede a troca; o cartão atualiza na hora e chama a API */
  aoEscolher: (reacao: Reacao | null) => void
  /** Prévia da escola: mostra, mas não reage */
  desabilitado?: boolean
}

/**
 * Reagir: um toque dá ❤️ (ou tira a reação); segurar o dedo, parar o mouse em cima ou o botão
 * ao lado abrem as cinco opções. As opções andam com as setas do teclado e fecham com Esc.
 */
export function BotaoDeReagir({ reacoes, aoEscolher, desabilitado = false }: BotaoDeReagirProps) {
  const [aberto, setAberto] = useState(false)
  const abertoPor = useRef<AbertoPor>("botao")
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inicioDoToque = useRef<{ x: number; y: number } | null>(null)
  const ignorarProximoClique = useRef(false)
  const opcoes = useRef<Array<HTMLButtonElement | null>>([])
  const minha = reacoes.minha

  const limpar = () => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = null
  }
  useEffect(() => limpar, [])

  const abrir = (por: AbertoPor) => {
    abertoPor.current = por
    setAberto(true)
  }

  const escolher = (reacao: Reacao | null) => {
    limpar()
    setAberto(false)
    aoEscolher(reacao)
  }

  // Mouse: abre depois de parar em cima, fecha um pouco depois de sair (dá tempo de chegar às opções)
  const aoEntrarComMouse = (evento: React.PointerEvent) => {
    if (evento.pointerType !== "mouse" || desabilitado) return
    limpar()
    if (!aberto) temporizador.current = setTimeout(() => abrir("mouse"), ESPERA_PARA_ABRIR_NO_MOUSE_MS)
  }
  const aoSairComMouse = (evento: React.PointerEvent) => {
    if (evento.pointerType !== "mouse") return
    limpar()
    if (aberto && abertoPor.current === "mouse") {
      temporizador.current = setTimeout(() => setAberto(false), ESPERA_PARA_FECHAR_NO_MOUSE_MS)
    }
  }

  // Toque: segurar abre as opções; o clique que vem ao soltar o dedo é ignorado
  const aoEncostar = (evento: React.PointerEvent) => {
    // Gesto novo: se o toque longo anterior não terminou em clique, nada fica pendurado
    ignorarProximoClique.current = false
    if (evento.pointerType === "mouse" || desabilitado) return
    inicioDoToque.current = { x: evento.clientX, y: evento.clientY }
    limpar()
    temporizador.current = setTimeout(() => {
      ignorarProximoClique.current = true
      navigator.vibrate?.(8)
      abrir("toque")
    }, ESPERA_DO_TOQUE_LONGO_MS)
  }
  const aoMoverDedo = (evento: React.PointerEvent) => {
    const inicio = inicioDoToque.current
    if (inicio && Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y) > 10) limpar()
  }
  const aoSoltar = () => {
    inicioDoToque.current = null
    if (!aberto) limpar()
  }

  const aoTocar = () => {
    if (ignorarProximoClique.current) {
      ignorarProximoClique.current = false
      return
    }
    escolher(reacaoDoToque(minha))
  }

  // Setas, Home e End andam entre as opções
  const aoTeclarNasOpcoes = (evento: React.KeyboardEvent) => {
    const atual = opcoes.current.findIndex((botao) => botao === document.activeElement)
    const ultimo = ORDEM_DAS_REACOES.length - 1
    const destino =
      evento.key === "ArrowRight" ? (atual + 1) % (ultimo + 1)
      : evento.key === "ArrowLeft" ? (atual - 1 + ultimo + 1) % (ultimo + 1)
      : evento.key === "Home" ? 0
      : evento.key === "End" ? ultimo
      : null
    if (destino === null) return
    evento.preventDefault()
    opcoes.current[destino]?.focus()
  }

  const rotulo = minha ? NOME_DA_REACAO[minha] : "Curtir"

  return (
    <Popover.Root
      open={aberto}
      onOpenChange={(abrirAgora) => {
        limpar()
        if (abrirAgora) abrir("botao")
        else setAberto(false)
      }}
    >
      <Popover.Anchor asChild>
        <div className="flex items-center" onPointerEnter={aoEntrarComMouse} onPointerLeave={aoSairComMouse}>
          <motion.button
            type="button"
            disabled={desabilitado}
            aria-pressed={minha !== null}
            onClick={aoTocar}
            onPointerDown={aoEncostar}
            onPointerMove={aoMoverDedo}
            onPointerUp={aoSoltar}
            onPointerCancel={aoSoltar}
            onContextMenu={(evento) => evento.preventDefault()}
            whileTap={desabilitado ? undefined : { scale: ESCALA_AO_TOCAR }}
            transition={MOLA.firme}
            className={cn(
              "inline-flex h-9 select-none items-center gap-1.5 rounded-l-full py-1.5 pl-3 pr-2 text-sm font-medium text-muted-foreground outline-none transition-colors [-webkit-touch-callout:none] [touch-action:manipulation]",
              "hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none",
              minha && COR_DA_REACAO[minha],
            )}
          >
            <span className="relative flex size-5 items-center justify-center" aria-hidden="true">
              <AnimatePresence mode="popLayout" initial={false}>
                {minha ? (
                  <motion.span
                    key={minha}
                    className="text-[17px] leading-none"
                    initial={{ scale: 0.3, opacity: 0 }}
                    animate={{ scale: [0.3, 1.35, 1], opacity: 1 }}
                    exit={{ scale: 0.3, opacity: 0, transition: { duration: DURACAO.instantanea } }}
                    transition={{ duration: DURACAO.lenta, ease: CURVA.saida, times: [0, 0.55, 1] }}
                  >
                    {REACOES[minha]}
                  </motion.span>
                ) : (
                  <motion.span
                    key="vazio"
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ duration: DURACAO.rapida }}
                    className="flex"
                  >
                    <Heart className="size-[18px]" />
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <span>{rotulo}</span>
          </motion.button>
          <Popover.Trigger asChild>
            <motion.button
              type="button"
              disabled={desabilitado}
              aria-label="Mais reações"
              whileTap={desabilitado ? undefined : { scale: ESCALA_AO_TOCAR }}
              transition={MOLA.firme}
              className="inline-flex h-9 items-center rounded-r-full py-1.5 pl-1.5 pr-2.5 text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
            >
              <SmilePlus className="size-[17px]" aria-hidden="true" />
            </motion.button>
          </Popover.Trigger>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label="Escolher reação"
          // Aberto pelo mouse parado em cima, o foco fica onde está; pelo botão ou pelo toque, vai para as opções
          onOpenAutoFocus={(evento) => {
            evento.preventDefault()
            if (abertoPor.current !== "mouse") {
              const indice = minha ? ORDEM_DAS_REACOES.indexOf(minha) : 0
              requestAnimationFrame(() => opcoes.current[indice]?.focus())
            }
          }}
          onPointerEnter={(evento) => {
            if (evento.pointerType === "mouse") limpar()
          }}
          onPointerLeave={aoSairComMouse}
          className="z-50 outline-none"
        >
          <motion.div
            role="group"
            aria-label="Reações"
            onKeyDown={aoTeclarNasOpcoes}
            initial={{ opacity: 0, scale: 0.85, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={MOLA.suave}
            style={{ transformOrigin: "bottom left" }}
            className="flex items-center gap-0.5 rounded-full border bg-popover p-1 shadow-lg shadow-foreground/10"
          >
            {ORDEM_DAS_REACOES.map((reacao, i) => {
              const escolhida = minha === reacao
              return (
                <motion.button
                  key={reacao}
                  ref={(botao) => {
                    opcoes.current[i] = botao
                  }}
                  type="button"
                  aria-label={NOME_DA_REACAO[reacao]}
                  aria-pressed={escolhida}
                  title={NOME_DA_REACAO[reacao]}
                  onClick={() => escolher(escolhida ? null : reacao)}
                  initial={{ opacity: 0, y: 8, scale: 0.6 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ ...MOLA.viva, delay: i * 0.03 }}
                  whileHover={{ scale: 1.25, y: -3 }}
                  whileTap={{ scale: 0.9 }}
                  className={cn(
                    "flex size-11 items-center justify-center rounded-full text-[26px] leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                    escolhida ? "bg-brand-50" : "hover:bg-muted",
                  )}
                >
                  <span aria-hidden="true">{REACOES[reacao]}</span>
                </motion.button>
              )
            })}
          </motion.div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** As reações mais usadas e o total, com o número por extenso para o leitor de tela */
export function ResumoDasReacoes({ reacoes, className }: { reacoes: ReacoesDoPost; className?: string }) {
  const principais = reacoesPrincipais(reacoes.contagem)
  const descricao = reacoes.total === 0 ? "Nenhuma reação" : plural(reacoes.total, "reação", "reações")
  return (
    <span
      role="status"
      aria-label={descricao}
      className={cn(
        "inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-opacity duration-200",
        reacoes.total === 0 && "opacity-0",
        className,
      )}
    >
      <span className="flex -space-x-1" aria-hidden="true">
        <AnimatePresence initial={false} mode="popLayout">
          {principais.map((reacao) => (
            <motion.span
              key={reacao}
              layout
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.4, opacity: 0 }}
              transition={MOLA.viva}
              className="flex size-5 items-center justify-center rounded-full bg-card text-[13px] leading-none ring-2 ring-card"
            >
              {REACOES[reacao]}
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
      <NumeroAnimado valor={reacoes.total} className="min-w-[1ch]" />
    </span>
  )
}
