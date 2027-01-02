"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { CheckCheck, Loader2 } from "lucide-react"
import { ESCALA_AO_TOCAR, MOLA, TROCA } from "@/lib/movimento"
import { cn } from "@/lib/utils"
import { formatarDiaEHora } from "./formatacao"

interface CienteProps {
  cienteEm: string | null
  /** Dá o ciente. Rejeita com a mensagem do servidor. */
  aoDarCiente?: () => Promise<void>
  desabilitado?: boolean
}

// "Ciente": a escola pediu que a família confirme que leu. Antes, o pedido e o botão; depois, a
// confirmação com a data. As duas versões ocupam o mesmo espaço e trocam com um fade.
export function Ciente({ cienteEm, aoDarCiente, desabilitado = false }: CienteProps) {
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const confirmar = async () => {
    if (!aoDarCiente || enviando) return
    setEnviando(true)
    setErro(null)
    try {
      await aoDarCiente()
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível confirmar. Tente de novo.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <AnimatePresence mode="popLayout" initial={false}>
        {cienteEm ? (
          <motion.div
            key="feito"
            variants={TROCA}
            initial="oculto"
            animate="visivel"
            exit="saindo"
            className="flex min-h-12 items-center gap-3 rounded-xl border border-success-200 bg-success-50 px-3 py-2"
          >
            <motion.span
              initial={{ scale: 0.4 }}
              animate={{ scale: 1 }}
              transition={MOLA.viva}
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success-600 text-white"
              aria-hidden="true"
            >
              <CheckCheck className="size-4" />
            </motion.span>
            <p className="text-sm text-success-900">
              <span className="font-semibold">Você deu ciente</span>{" "}
              <span className="text-success-800">
                em <time dateTime={cienteEm}>{formatarDiaEHora(cienteEm)}</time>
              </span>
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="pedido"
            variants={TROCA}
            initial="oculto"
            animate="visivel"
            exit="saindo"
            className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 py-2 pl-3 pr-2"
          >
            <p className="text-sm text-warning-900">A escola pediu que você confirme a leitura.</p>
            <motion.button
              type="button"
              onClick={confirmar}
              disabled={desabilitado || enviando}
              whileTap={desabilitado ? undefined : { scale: ESCALA_AO_TOCAR }}
              transition={MOLA.firme}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground shadow-sm outline-none transition-colors",
                "hover:bg-brand-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-70",
                desabilitado && "cursor-not-allowed",
              )}
            >
              {enviando ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <CheckCheck className="size-4" aria-hidden="true" />}
              Estou ciente
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
      {erro && (
        <p role="alert" className="text-xs font-medium text-danger-700">
          {erro}
        </p>
      )}
    </div>
  )
}
