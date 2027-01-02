"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import type { ItemDoFeed } from "@/lib/feed/tipos"
import { ENTRADA_CSS, estiloDaEntradaCss } from "@/lib/movimento"
import * as api from "./api"
import { CartaoDoPost, type AtualizarPost } from "./CartaoDoPost"
import { ProvedorDeMovimento } from "./ProvedorDeMovimento"
import { RelogioDoFeed } from "./relogio"
import { liberarLeitura, reservarLeitura } from "./useMarcarLido"

export function LinkDeVolta() {
  return (
    <Link
      href="/parents"
      className="inline-flex h-9 items-center gap-1.5 rounded-full pr-3 pl-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Voltar para o início
    </Link>
  )
}

// Um post inteiro (o link do WhatsApp abre aqui), com as mesmas ações do feed.
// Abrir a página já marca o post como lido.
export function PaginaDoPost({ item: inicial, agora }: { item: ItemDoFeed; agora: number }) {
  const [item, setItem] = useState(inicial)
  const atualizar = useCallback<AtualizarPost>((_chave, f) => setItem((anterior) => f(anterior)), [])

  useEffect(() => {
    if (inicial.lido || !reservarLeitura(inicial.chave)) return
    api.marcarLido(inicial.origem, inicial.id).then(
      () => setItem((anterior) => ({ ...anterior, lido: true })),
      () => liberarLeitura(inicial.chave),
    )
  }, [inicial])

  return (
    <ProvedorDeMovimento>
      <RelogioDoFeed agoraInicial={agora}>
        <div className="mx-auto w-full max-w-[640px] space-y-3">
          <LinkDeVolta />
          <CartaoDoPost
            item={item}
            aoAtualizar={atualizar}
            completo
            nivelDoTitulo={1}
            className={ENTRADA_CSS}
            style={estiloDaEntradaCss(0)}
          />
        </div>
      </RelogioDoFeed>
    </ProvedorDeMovimento>
  )
}
