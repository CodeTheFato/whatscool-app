"use client"

import { useEffect, useRef } from "react"

const TEMPO_VISIVEL_MS = 1000
const PARTE_VISIVEL = 0.6

// Posts já enviados como lidos nesta aba: cada um vai uma vez só, mesmo se o cartão remontar
const enviados = new Set<string>()

/** Já foi marcado como lido nesta aba (ou está sendo). Marca na primeira chamada. */
export function reservarLeitura(chave: string): boolean {
  if (enviados.has(chave)) return false
  enviados.add(chave)
  return true
}

export function liberarLeitura(chave: string) {
  enviados.delete(chave)
}

/**
 * Chama `aoLer` uma vez quando o elemento fica pelo menos 60% visível por cerca de 1 segundo
 * (ou, se for mais alto que a tela, quando ocupa 60% dela).
 */
export function useMarcarLido<T extends HTMLElement>(ativo: boolean, aoLer: () => void) {
  const ref = useRef<T>(null)
  const aoLerRef = useRef(aoLer)
  useEffect(() => {
    aoLerRef.current = aoLer
  })

  useEffect(() => {
    const elemento = ref.current
    if (!ativo || !elemento || typeof IntersectionObserver === "undefined") return
    let relogio: ReturnType<typeof setTimeout> | null = null
    const parar = () => {
      if (relogio) clearTimeout(relogio)
      relogio = null
    }

    const observador = new IntersectionObserver(
      ([entrada]) => {
        const alturaDaTela = entrada.rootBounds?.height ?? window.innerHeight
        const visivel =
          entrada.isIntersecting &&
          (entrada.intersectionRatio >= PARTE_VISIVEL || entrada.intersectionRect.height >= alturaDaTela * PARTE_VISIVEL)
        if (!visivel) return parar()
        if (!relogio) {
          relogio = setTimeout(() => {
            observador.disconnect()
            aoLerRef.current()
          }, TEMPO_VISIVEL_MS)
        }
      },
      { threshold: [0, 0.25, 0.5, PARTE_VISIVEL, 0.75, 1] },
    )
    observador.observe(elemento)
    return () => {
      parar()
      observador.disconnect()
    }
  }, [ativo])

  return ref
}
