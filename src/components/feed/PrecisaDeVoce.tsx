"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { CalendarCheck, CheckCheck, ChevronDown, ChevronRight, FileSignature, PartyPopper, BookOpen, Sparkles } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import type { PrecisaDeVoce as Pendencias, ResumoDoPost } from "@/lib/feed/tipos"
import { CURVA, DURACAO, MOLA } from "@/lib/movimento"
import { cn } from "@/lib/utils"
import { NumeroAnimado } from "./NumeroAnimado"
import { diaRelativo, listaDeNomes, plural, primeiroNome } from "./formatacao"
import { useAgora } from "./relogio"

const VISIVEIS = 3

interface Linha {
  chave: string
  icone: LucideIcon
  tom: string
  acao: string
  titulo: string
  detalhe: string | null
  post: ResumoDoPost | null
}

// Do mais urgente ao que pode esperar: o que é hoje, a lição de amanhã, a presença com prazo, o ciente
function linhasDe(precisa: Pendencias, agora: number): Linha[] {
  const nomes = (resumo: ResumoDoPost) => listaDeNomes(resumo.filhos.map(primeiroNome))
  return [
    ...precisa.eventosDeHoje.map<Linha>((p) => ({
      chave: `evento:${p.chave}`,
      icone: PartyPopper,
      tom: "bg-highlight-50 text-highlight-600",
      acao: p.filhos.length ? `Hoje · ${nomes(p)}` : "Hoje",
      titulo: p.titulo,
      detalhe: null,
      post: p,
    })),
    ...precisa.licoesParaAmanha.map<Linha>((p) => ({
      chave: `licao:${p.chave}`,
      icone: BookOpen,
      tom: "bg-warning-50 text-warning-700",
      acao: p.filhos.length ? `Lição para amanhã · ${nomes(p)}` : "Lição para amanhã",
      titulo: p.titulo,
      detalhe: null,
      post: p,
    })),
    ...precisa.presencasPendentes.map<Linha>((p) => ({
      chave: `presenca:${p.chave}`,
      icone: CalendarCheck,
      tom: "bg-highlight-50 text-highlight-600",
      acao: p.filhos.length ? `Confirme a presença de ${nomes(p)}` : "Confirme a presença",
      titulo: p.titulo,
      detalhe: p.quando ? `até ${diaRelativo(p.quando, agora)}` : null,
      post: p,
    })),
    ...precisa.cientesPendentes.map<Linha>((p) => ({
      chave: `ciente:${p.chave}`,
      icone: CheckCheck,
      tom: "bg-brand-50 text-brand-600",
      acao: "Dê ciente",
      titulo: p.titulo,
      detalhe: null,
      post: p,
    })),
    ...precisa.autorizacoesPendentes.map<Linha>((a) => ({
      chave: `autorizacao:${a.id}`,
      icone: FileSignature,
      tom: "bg-danger-50 text-danger-600",
      acao: `Autorização pendente · ${primeiroNome(a.aluno)}`,
      titulo: a.titulo,
      detalhe: "Fale com a secretaria",
      post: null,
    })),
  ]
}

interface PrecisaDeVoceProps {
  precisa: Pendencias
  /** Leva ao post (rola até ele no feed ou abre a página dele) */
  aoAbrir: (post: ResumoDoPost) => void
  className?: string
}

// O que a família precisa fazer, no topo do feed (ou na coluna do lado, em tela larga).
// Cada linha leva ao post; o que é resolvido sai da lista com animação.
export function PrecisaDeVoce({ precisa, aoAbrir, className }: PrecisaDeVoceProps) {
  const agora = useAgora()
  const [tudo, setTudo] = useState(false)
  const linhas = linhasDe(precisa, agora)
  const mostradas = tudo ? linhas : linhas.slice(0, VISIVEIS)
  const escondidas = linhas.length - mostradas.length

  if (precisa.total === 0) {
    return (
      <section aria-labelledby="titulo-precisa-de-voce" className={cn("rounded-2xl border bg-card px-4 py-3", className)}>
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-50 text-success-600" aria-hidden="true">
            <Sparkles className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <h2 id="titulo-precisa-de-voce" className="text-sm font-semibold">
              Tudo em dia
            </h2>
            <p className="text-xs text-muted-foreground">Nada esperando por você agora.</p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section aria-labelledby="titulo-precisa-de-voce" className={cn("overflow-hidden rounded-2xl border bg-card", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-1.5">
        <h2 id="titulo-precisa-de-voce" className="flex items-center gap-2 text-[15px] font-semibold">
          Precisa de você
          <span
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-semibold text-danger-foreground"
            aria-hidden="true"
          >
            <NumeroAnimado valor={precisa.total} />
          </span>
          <span className="sr-only">: {plural(precisa.total, "pendência", "pendências")}</span>
        </h2>
      </div>
      <ul className="px-1.5 pb-1.5">
        <AnimatePresence initial={false}>
          {mostradas.map((linha) => {
            const Icone = linha.icone
            const conteudo = (
              <>
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", linha.tom)} aria-hidden="true">
                  <Icone className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-xs font-medium text-muted-foreground">
                    {linha.acao}
                    {linha.detalhe && <span className="font-normal"> · {linha.detalhe}</span>}
                  </span>
                  <span className="block truncate text-sm font-medium text-foreground">{linha.titulo}</span>
                </span>
                {linha.post && <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />}
              </>
            )
            return (
              <motion.li
                key={linha.chave}
                layout="position"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24, transition: { duration: DURACAO.rapida, ease: CURVA.entrada } }}
                transition={MOLA.suave}
              >
                {linha.post ? (
                  <button
                    type="button"
                    onClick={() => aoAbrir(linha.post!)}
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {conteudo}
                  </button>
                ) : (
                  <div className="flex w-full items-center gap-3 px-2.5 py-2">{conteudo}</div>
                )}
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {(escondidas > 0 || tudo) && linhas.length > VISIVEIS && (
        <button
          type="button"
          onClick={() => setTudo((v) => !v)}
          aria-expanded={tudo}
          className="flex w-full items-center justify-center gap-1 border-t py-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {tudo ? "Mostrar menos" : `Ver mais ${escondidas}`}
          <ChevronDown className={cn("size-3.5 transition-transform", tudo && "rotate-180")} aria-hidden="true" />
        </button>
      )}
    </section>
  )
}
