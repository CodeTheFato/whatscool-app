"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import { toast } from "sonner"
import { MessageCircle, School, Users } from "lucide-react"
import type { ItemDoFeed, Reacao, ReacoesDoPost } from "@/lib/feed/tipos"
import { CURVA, DURACAO, ESCALA_AO_TOCAR, MOLA } from "@/lib/movimento"
import { cn } from "@/lib/utils"
import { iniciais } from "@/components/navegacao/rotas"
import * as api from "./api"
import { APARENCIA_DO_TIPO, COR_DO_AUTOR, PAPEL_DO_AUTOR, categoriaNoSelo } from "./aparencia"
import { Ciente } from "./Ciente"
import { diaRelativo, formatarDataCompleta, listaDeNomes, primeiroNome, tempoRelativo } from "./formatacao"
import { Presenca, type PedidoDePresenca } from "./Presenca"
import { BotaoDeReagir, ResumoDasReacoes } from "./Reacoes"
import { Responder } from "./Responder"
import { aplicarReacao } from "./regras"
import { TextoDoPost } from "./TextoDoPost"
import { liberarLeitura, reservarLeitura, useMarcarLido } from "./useMarcarLido"
import { useAgora } from "./relogio"
import { ProvedorDeMovimento } from "./ProvedorDeMovimento"

/** Atualiza um post na lista de quem mostra o cartão (o feed, a página do post) */
export type AtualizarPost = (chave: string, atualizar: (anterior: ItemDoFeed) => ItemDoFeed) => void

export interface CartaoDoPostProps {
  item: ItemDoFeed
  /**
   * "responsavel": o feed da família, com reações, ciente, presença e resposta ligados à API.
   * "previa": como a família vai ver o post (a escola escrevendo um comunicado). Nada chama a API,
   * os botões aparecem desligados e o post não é marcado como lido.
   */
  modo?: "responsavel" | "previa"
  /** Recebe cada mudança do post (otimista e a confirmada pelo servidor). Sem ele, o cartão guarda sozinho. */
  aoAtualizar?: AtualizarPost
  /** Texto inteiro, sem "ver mais" e sem link no título (página do post) */
  completo?: boolean
  /** Realce passageiro (veio do "Precisa de você") */
  destacado?: boolean
  /** Nível do título para a estrutura da página (h3 no feed, h1 na página do post) */
  nivelDoTitulo?: 1 | 2 | 3
  /** Instante de referência para "há 2 h" (prévia); no feed vem do RelogioDoFeed */
  agora?: number
  /** Posição no feed (role="feed"): 1, 2, 3... O total fica em aberto enquanto há mais páginas. */
  posicaoNoFeed?: number
  totalNoFeed?: number
  className?: string
  style?: React.CSSProperties
}

export const hrefDoPost = (item: Pick<ItemDoFeed, "origem" | "id">) => `/parents/post/${item.origem}/${item.id}`
export const idDoCartao = (item: Pick<ItemDoFeed, "origem" | "id">) => `post-${item.origem}-${item.id}`

/**
 * Cartão de um post do feed (comunicado, lição, evento ou recado). O mesmo cartão serve ao feed
 * do responsável, à página do post (link do WhatsApp) e à prévia da escola (`modo="previa"`).
 */
export function CartaoDoPost({
  item: itemDaProp,
  modo = "responsavel",
  aoAtualizar,
  completo = false,
  destacado = false,
  nivelDoTitulo = 3,
  agora,
  posicaoNoFeed,
  totalNoFeed,
  className,
  style,
}: CartaoDoPostProps) {
  // Sem `aoAtualizar` o cartão guarda o próprio estado (página do post)
  const [itemLocal, setItemLocal] = useState(itemDaProp)
  const [itemDeOrigem, setItemDeOrigem] = useState(itemDaProp)
  if (itemDaProp !== itemDeOrigem) {
    setItemDeOrigem(itemDaProp)
    setItemLocal(itemDaProp)
  }
  const item = aoAtualizar ? itemDaProp : itemLocal
  const previa = modo === "previa"

  const atualizar = useCallback<(f: (anterior: ItemDoFeed) => ItemDoFeed) => void>(
    (f) => {
      if (aoAtualizar) aoAtualizar(itemDaProp.chave, f)
      else setItemLocal((anterior) => f(anterior))
    },
    [aoAtualizar, itemDaProp.chave],
  )

  const instante = useAgora(agora)
  const aparencia = APARENCIA_DO_TIPO[item.tipo]
  const IconeDoTipo = aparencia.icone
  const categoria = categoriaNoSelo(item)
  const [respondendo, setRespondendo] = useState(false)

  // --- Leitura: 60% visível por 1 segundo ---
  const marcarComoLido = useCallback(() => {
    if (!reservarLeitura(item.chave)) return
    atualizar((anterior) => ({ ...anterior, lido: true }))
    api.marcarLido(item.origem, item.id).catch(() => {
      // Tenta de novo na próxima vez que o post aparecer
      liberarLeitura(item.chave)
      atualizar((anterior) => ({ ...anterior, lido: false }))
    })
  }, [atualizar, item.chave, item.origem, item.id])
  const refDaLeitura = useMarcarLido<HTMLElement>(!previa && !item.lido, marcarComoLido)

  // --- Reações: atualiza na hora; se o servidor recusar, volta ao que estava e avisa ---
  // Vale a resposta do último toque; as anteriores só atualizam o "último estado confirmado"
  const reacoesConfirmadas = useRef<ReacoesDoPost>(item.reacoes)
  const pedidoDeReacao = useRef(0)
  const reacoesEmVoo = useRef(0)
  useEffect(() => {
    if (reacoesEmVoo.current === 0) reacoesConfirmadas.current = item.reacoes
  }, [item.reacoes])
  const reagir = (nova: Reacao | null) => {
    if (previa) return
    const meuPedido = ++pedidoDeReacao.current
    reacoesEmVoo.current += 1
    atualizar((anterior) => ({ ...anterior, reacoes: aplicarReacao(anterior.reacoes, nova) }))
    api
      .reagir(item.origem, item.id, nova)
      .then((doServidor) => {
        reacoesConfirmadas.current = doServidor
        if (meuPedido === pedidoDeReacao.current) atualizar((anterior) => ({ ...anterior, reacoes: doServidor }))
      })
      .catch((erro: unknown) => {
        if (meuPedido !== pedidoDeReacao.current) return
        atualizar((anterior) => ({ ...anterior, reacoes: reacoesConfirmadas.current }))
        toast.error(erro instanceof Error ? erro.message : "Não foi possível reagir. Tente de novo.")
      })
      .finally(() => {
        reacoesEmVoo.current -= 1
      })
  }

  // --- Ciente ---
  const darCiente = async () => {
    const { cienteEm } = await api.darCiente(item.id)
    atualizar((anterior) => ({ ...anterior, cienteEm, lido: true }))
  }

  // --- Presença: a resposta aparece na hora; se o servidor recusar, volta e mostra o motivo ---
  const responderPresenca = async (pedido: PedidoDePresenca) => {
    const antes = item.presenca
    atualizar((anterior) =>
      anterior.presenca
        ? {
            ...anterior,
            presenca: {
              ...anterior.presenca,
              respostas: anterior.presenca.respostas.map((r) =>
                r.studentId === pedido.studentId ? { ...r, resposta: pedido.resposta, pessoas: pedido.pessoas } : r,
              ),
            },
          }
        : anterior,
    )
    try {
      const presenca = await api.responderPresenca(item.origem, item.id, pedido)
      atualizar((anterior) => ({ ...anterior, presenca }))
    } catch (erro) {
      const prazoAcabou = erro instanceof api.ErroDoFeed && erro.status === 409
      atualizar((anterior) => ({
        ...anterior,
        presenca: antes && prazoAcabou ? { ...antes, encerrada: true } : antes,
      }))
      throw erro
    }
  }

  // Realce: um anel que aparece e some (só opacidade). Cada vez que `destacado` liga, acende de novo.
  const [realce, setRealce] = useState(0)
  const [estavaDestacado, setEstavaDestacado] = useState(destacado)
  if (destacado !== estavaDestacado) {
    setEstavaDestacado(destacado)
    if (destacado) setRealce((vez) => vez + 1)
  }

  const Titulo = `h${nivelDoTitulo}` as const
  // Professor: a matéria diz mais que o cargo ("Rafael Lima · Matemática"). O nome que já é o cargo
  // (a conta "Secretaria") não se repete.
  const papel = PAPEL_DO_AUTOR[item.autor.papel]
  const complementoDoAutor =
    item.autor.papel === "TEACHER" && item.materia ? item.materia : item.autor.nome.trim() === papel ? null : papel
  const paraQuem =
    item.filhos.length > 0 ? listaDeNomes(item.filhos.map((f) => primeiroNome(f.nome))) : null
  const mostraReacoes = item.reacoes.permitidas
  const mostraResponder = item.permiteResposta && item.origem === "comunicado"
  const temRodape = mostraReacoes || mostraResponder
  const idDoTitulo = `titulo-${idDoCartao(item)}`

  return (
    // MotionConfig também aqui: a prévia da escola usa o cartão fora do feed
    <ProvedorDeMovimento>
      <article
        ref={refDaLeitura}
        id={idDoCartao(item)}
        tabIndex={-1}
        aria-labelledby={idDoTitulo}
        aria-posinset={posicaoNoFeed}
        aria-setsize={posicaoNoFeed ? (totalNoFeed ?? -1) : undefined}
        data-lido={item.lido}
        data-chave={item.chave}
        style={style}
        className={cn(
          "relative scroll-mt-32 rounded-2xl border bg-card text-card-foreground shadow-[0_1px_2px_rgb(0_0_0/0.04)] outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        {/* Anel do realce (Precisa de você) */}
        <AnimatePresence>
          {realce > 0 && (
            <motion.span
              key={realce}
              aria-hidden="true"
              className="pointer-events-none absolute -inset-px rounded-2xl ring-2 ring-brand-500"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 1, 0] }}
              transition={{ duration: 2.2, times: [0, 0.1, 0.7, 1], ease: CURVA.padrao }}
              onAnimationComplete={() => setRealce(0)}
            />
          )}
        </AnimatePresence>

        <div className="p-4 sm:p-5">
          {/* Quem publicou, para quem e quando */}
          <header className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                COR_DO_AUTOR[item.autor.papel],
              )}
            >
              {iniciais(item.autor.nome)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <p className="min-w-0 truncate text-sm">
                  <span className="font-semibold text-foreground">{item.autor.nome}</span>
                  {complementoDoAutor && <span className="text-muted-foreground"> · {complementoDoAutor}</span>}
                </p>
                <span className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <AnimatePresence initial={false}>
                    {!item.lido && !previa && (
                      <motion.span
                        key="novo"
                        exit={{ opacity: 0, scale: 0.5 }}
                        transition={{ duration: DURACAO.base, delay: 0.6 }}
                        className="size-2 rounded-full bg-brand"
                        title="Novo"
                      >
                        <span className="sr-only">Novo</span>
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <time dateTime={item.publicadoEm} title={formatarDataCompleta(item.publicadoEm)}>
                    {tempoRelativo(item.publicadoEm, instante)}
                  </time>
                </span>
              </div>
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                {item.turma ? (
                  <span className="truncate">{item.turma.nome}</span>
                ) : (
                  <span className="flex items-center gap-1 truncate">
                    <School className="size-3.5 shrink-0" aria-hidden="true" />
                    {item.tipo === "COMUNICADO" ? "Escola toda" : "Várias turmas"}
                  </span>
                )}
                {paraQuem && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="flex min-w-0 items-center gap-1 truncate">
                      <Users className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="sr-only">Para </span>
                      <span className="truncate">{paraQuem}</span>
                    </span>
                  </>
                )}
              </p>
            </div>
          </header>

          {/* Tipo, data que importa e título */}
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                aparencia.selo,
              )}
            >
              <IconeDoTipo className="size-3.5" aria-hidden="true" />
              {aparencia.nome}
              {categoria && <span className="font-normal opacity-80">· {categoria}</span>}
            </span>
            {item.data && (item.tipo === "LICAO" || item.tipo === "EVENTO") && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground/80">
                {item.tipo === "LICAO" ? "Entrega " : ""}
                <time dateTime={item.data}>{diaRelativo(item.data, instante)}</time>
              </span>
            )}
          </div>

          <Titulo
            id={idDoTitulo}
            className={cn(
              "mt-2 text-pretty font-semibold leading-snug tracking-tight text-foreground",
              nivelDoTitulo === 1 ? "text-xl sm:text-2xl" : "text-[17px]",
            )}
          >
            {completo || previa ? (
              item.titulo
            ) : (
              <Link
                href={hrefDoPost(item)}
                className="rounded-sm outline-none hover:underline hover:decoration-foreground/30 hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring"
              >
                {item.titulo}
              </Link>
            )}
          </Titulo>

          <TextoDoPost texto={item.texto} completo={completo} className="mt-1.5" />

          {(item.pedeCiente || item.presenca) && (
            <div className="mt-4 space-y-3">
              {item.pedeCiente && (
                <Ciente cienteEm={item.cienteEm} aoDarCiente={previa ? undefined : darCiente} desabilitado={previa} />
              )}
              {item.presenca && (
                <Presenca presenca={item.presenca} aoResponder={previa ? undefined : responderPresenca} desabilitado={previa} />
              )}
            </div>
          )}
        </div>

        {temRodape && (
          <footer className="flex items-center gap-1 border-t px-2 py-1.5 sm:px-3">
            {mostraReacoes && (
              <>
                <BotaoDeReagir reacoes={item.reacoes} aoEscolher={reagir} desabilitado={previa} />
                <ResumoDasReacoes reacoes={item.reacoes} className="ml-1.5" />
              </>
            )}
            {mostraResponder && (
              <motion.button
                type="button"
                onClick={() => setRespondendo(true)}
                disabled={previa}
                whileTap={previa ? undefined : { scale: ESCALA_AO_TOCAR }}
                transition={MOLA.firme}
                className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
              >
                <MessageCircle className="size-[18px]" aria-hidden="true" />
                Responder
              </motion.button>
            )}
          </footer>
        )}

        {mostraResponder && !previa && (
          <Responder
            aberto={respondendo}
            aoMudarAberto={setRespondendo}
            comunicadoId={item.id}
            titulo={item.titulo}
            autor={item.autor.nome}
          />
        )}
      </article>
    </ProvedorDeMovimento>
  )
}
