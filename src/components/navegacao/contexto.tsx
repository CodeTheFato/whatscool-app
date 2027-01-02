"use client"

import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { usePathname } from "next/navigation"
import type { ContadoresDoMenu } from "@/lib/queries/menu"
import type { Papel } from "./menus"

/** Quem está logado, como o layout do servidor leu da sessão */
export interface UsuarioDaNavegacao {
  id: string
  nome: string
  email: string | null
  papel: Papel
  /** Nome da escola (o admin da plataforma não tem) */
  escola: string | null
  avatar: string | null
}

interface ValorDaNavegacao {
  usuario: UsuarioDaNavegacao
  /** null enquanto carrega ou se a busca falhar: aí nenhum número aparece */
  contadores: ContadoresDoMenu | null
}

const ContextoDaNavegacao = createContext<ValorDaNavegacao | null>(null)

export function useNavegacao(): ValorDaNavegacao {
  const valor = useContext(ContextoDaNavegacao)
  if (!valor) throw new Error("useNavegacao precisa estar dentro de ProvedorDaNavegacao")
  return valor
}

// Uma busca só alimenta o menu lateral, a barra inferior e o sino. Ela se repete a cada troca de tela
// (abrir uma conversa muda os não lidos) e quando a pessoa volta para a aba.
export function ProvedorDaNavegacao({ usuario, children }: { usuario: UsuarioDaNavegacao; children: React.ReactNode }) {
  const pathname = usePathname()
  const [contadores, setContadores] = useState<ContadoresDoMenu | null>(null)
  const [voltouParaAba, setVoltouParaAba] = useState(0)
  const semContadores = usuario.papel === "ADMIN"

  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === "visible") setVoltouParaAba((vezes) => vezes + 1)
    }
    document.addEventListener("visibilitychange", aoVoltar)
    return () => document.removeEventListener("visibilitychange", aoVoltar)
  }, [])

  useEffect(() => {
    if (semContadores) return
    let ativo = true
    fetch("/api/menu/contadores", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? (resposta.json() as Promise<ContadoresDoMenu>) : null))
      .then((dados) => {
        if (ativo && dados) setContadores(dados)
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [pathname, voltouParaAba, semContadores])

  const valor = useMemo(() => ({ usuario, contadores }), [usuario, contadores])
  return <ContextoDaNavegacao.Provider value={valor}>{children}</ContextoDaNavegacao.Provider>
}
