"use client"

import { MotionConfig } from "motion/react"
import { DURACAO, CURVA } from "@/lib/movimento"

// Tudo o que anima com Motion fica aqui dentro (convenção em src/lib/movimento.ts).
// reducedMotion="user": com "reduzir movimento" ligado no sistema, transform some e só a opacidade anima.
export function ProvedorDeMovimento({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: DURACAO.base, ease: CURVA.saida }}>
      {children}
    </MotionConfig>
  )
}
