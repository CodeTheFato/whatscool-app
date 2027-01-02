"use client"

import { createContext, useContext, useEffect, useState } from "react"

// "Agora" compartilhado pelos cartões (tempo relativo, "hoje", "amanhã").
// O servidor manda o instante em que montou a página: o primeiro HTML do navegador sai igual ao do
// servidor (sem aviso de hidratação) e depois o relógio anda sozinho a cada minuto.
const ContextoDoRelogio = createContext<number | null>(null)

export function RelogioDoFeed({ agoraInicial, children }: { agoraInicial: number; children: React.ReactNode }) {
  const [agora, setAgora] = useState(agoraInicial)
  useEffect(() => {
    const atualizar = () => setAgora(Date.now())
    const relogio = setInterval(atualizar, 60_000)
    const aoVoltar = () => {
      if (document.visibilityState === "visible") atualizar()
    }
    document.addEventListener("visibilitychange", aoVoltar)
    return () => {
      clearInterval(relogio)
      document.removeEventListener("visibilitychange", aoVoltar)
    }
  }, [])
  return <ContextoDoRelogio.Provider value={agora}>{children}</ContextoDoRelogio.Provider>
}

/**
 * O instante de referência: o `agora` passado (prévia da escola), o do RelogioDoFeed, ou o do
 * navegador (só em tela montada no navegador; no servidor use RelogioDoFeed ou passe `agora`).
 */
export function useAgora(agora?: number): number {
  const doContexto = useContext(ContextoDoRelogio)
  const [local] = useState(() => Date.now())
  return agora ?? doContexto ?? local
}
