"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { CURVA, DURACAO } from "@/lib/movimento"
import { cn } from "@/lib/utils"

// Número que rola para cima quando sobe e para baixo quando desce (contagens de reações, pendências).
// Decorativo: quem usa dá o número por extenso ao leitor de tela (aria-label ou texto sr-only).
export function NumeroAnimado({ valor, className }: { valor: number; className?: string }) {
  // O valor anterior decide a direção (estado derivado, guardado durante a renderização)
  const [anterior, setAnterior] = useState(valor)
  const [direcao, setDirecao] = useState(1)
  if (valor !== anterior) {
    setAnterior(valor)
    setDirecao(valor > anterior ? 1 : -1)
  }

  return (
    <span aria-hidden="true" className={cn("relative inline-flex overflow-hidden tabular-nums", className)}>
      <AnimatePresence mode="popLayout" initial={false} custom={direcao}>
        <motion.span
          key={valor}
          custom={direcao}
          variants={{
            entrando: (d: number) => ({ y: d > 0 ? "80%" : "-80%", opacity: 0 }),
            parado: { y: 0, opacity: 1 },
            saindo: (d: number) => ({ y: d > 0 ? "-80%" : "80%", opacity: 0 }),
          }}
          initial="entrando"
          animate="parado"
          exit="saindo"
          transition={{ duration: DURACAO.rapida, ease: CURVA.saida }}
          className="inline-block"
        >
          {valor}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
