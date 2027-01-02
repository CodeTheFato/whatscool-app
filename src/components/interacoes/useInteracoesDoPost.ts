"use client"

// Carrega o que o painel de interações mostra: GET /api/feed/<origem>/<id>/interacoes (quem reagiu
// e a presença) e, se a tela ainda não tem o post, GET /api/feed/<origem>/<id> (se aceita reações,
// título). Os dois saem juntos.
import { useCallback, useEffect, useRef, useState } from "react"
import type { InteracoesDoPost, ItemDoFeedDaEscola, OrigemDoPost } from "@/lib/feed/tipos"

interface Estado {
  carregando: boolean
  erro: string | null
  interacoes: InteracoesDoPost | null
  item: ItemDoFeedDaEscola | null
  // Quando os dados chegaram: o "agora" das contas de prazo e de "hoje às 09:30" na tela
  atualizadoEm: Date | null
}

async function lerJson<T>(resposta: Response, padrao: string): Promise<T> {
  const corpo = await resposta.json().catch(() => null)
  if (!resposta.ok) throw new Error((corpo && typeof corpo.error === "string" && corpo.error) || padrao)
  return corpo as T
}

export function useInteracoesDoPost(origem: OrigemDoPost, id: string, itemDaTela?: ItemDoFeedDaEscola | null) {
  const [estado, setEstado] = useState<Estado>({
    carregando: true,
    erro: null,
    interacoes: null,
    item: itemDaTela ?? null,
    atualizadoEm: null,
  })
  const temItem = Boolean(itemDaTela)
  const pedido = useRef(0)

  const carregar = useCallback(
    async (silencioso = false) => {
      const numero = ++pedido.current
      if (!silencioso) setEstado((atual) => ({ ...atual, carregando: true, erro: null }))
      try {
        const base = `/api/feed/${origem}/${encodeURIComponent(id)}`
        const [interacoes, item] = await Promise.all([
          fetch(`${base}/interacoes`, { cache: "no-store" }).then((r) => lerJson<InteracoesDoPost>(r, "Não foi possível carregar as interações")),
          temItem ? Promise.resolve(null) : fetch(base, { cache: "no-store" }).then((r) => lerJson<ItemDoFeedDaEscola>(r, "Não foi possível carregar o post")),
        ])
        if (numero !== pedido.current) return
        setEstado((atual) => ({ carregando: false, erro: null, interacoes, item: item ?? atual.item, atualizadoEm: new Date() }))
      } catch (e) {
        if (numero !== pedido.current) return
        setEstado((atual) => ({ ...atual, carregando: false, erro: e instanceof Error ? e.message : "Não foi possível carregar as interações" }))
      }
    },
    [origem, id, temItem],
  )

  useEffect(() => {
    void carregar()
  }, [carregar])

  const item = itemDaTela ?? estado.item
  return { ...estado, item, recarregar: carregar }
}
