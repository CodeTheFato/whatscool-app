"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { partesDoTexto } from "./formatacao"

// Texto do post como a escola escreveu: quebras de linha mantidas, links clicáveis (só http e https),
// nada de HTML. Texto comprido fica em 5 linhas com "ver mais" por cima da última linha: o botão
// aparece depois de medir, sem empurrar nada (não muda a altura do cartão).
export function TextoDoPost({ texto, completo = false, className }: { texto: string; completo?: boolean; className?: string }) {
  const partes = useMemo(() => partesDoTexto(texto), [texto])
  const caixa = useRef<HTMLDivElement>(null)
  const id = useId()
  const [aberto, setAberto] = useState(completo)
  const [transborda, setTransborda] = useState(false)

  useEffect(() => {
    const elemento = caixa.current
    if (!elemento || aberto) return
    const medir = () => setTransborda(elemento.scrollHeight - elemento.clientHeight > 2)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [aberto, texto])

  if (!texto.trim()) return null

  return (
    <div className={cn("relative", className)}>
      <div
        ref={caixa}
        id={id}
        className={cn(
          "whitespace-pre-line break-words leading-relaxed text-foreground/90",
          completo ? "text-base sm:text-[17px] sm:leading-8" : "text-[15px]",
          !aberto && "line-clamp-5",
        )}
      >
        {partes.map((parte, i) =>
          parte.tipo === "link" ? (
            <a
              key={i}
              href={parte.href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="break-all font-medium text-brand-700 underline decoration-brand-300 underline-offset-2 hover:decoration-brand-600 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {parte.valor}
            </a>
          ) : (
            <span key={i}>{parte.valor}</span>
          ),
        )}
      </div>
      {!aberto && transborda && (
        <button
          type="button"
          onClick={() => setAberto(true)}
          aria-expanded={false}
          aria-controls={id}
          className="absolute bottom-0 right-0 rounded-sm bg-gradient-to-r from-transparent via-card via-30% to-card pl-10 text-[15px] font-medium leading-relaxed text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          … ver mais
        </button>
      )}
    </div>
  )
}
