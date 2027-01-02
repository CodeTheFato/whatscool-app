"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { ArrowUp, CheckCircle2, ChevronRight, Newspaper, RotateCw, Users } from "lucide-react"
import type { PaginaDoFeed, PrecisaDeVoce as Pendencias, ResumoDoPost, TipoDoPost } from "@/lib/feed/tipos"
import { chaveDoPost } from "@/lib/feed/tipos"
import { ENTRADA_CSS, ENTRADA_DO_CARTAO, MOLA, estiloDaEntradaCss } from "@/lib/movimento"
import { cn } from "@/lib/utils"
import { EstadoVazio } from "@/components/ui/estado-vazio"
import { Button } from "@/components/ui/button"
import { iniciais } from "@/components/navegacao/rotas"
import * as api from "./api"
import { APARENCIA_DO_TIPO } from "./aparencia"
import { CartaoDoPost, hrefDoPost, idDoCartao, type AtualizarPost } from "./CartaoDoPost"
import { EsqueletoDeCartoes } from "./EsqueletoDoFeed"
import { FiltrosDoFeed, type FilhoDoFiltro } from "./FiltrosDoFeed"
import { plural, primeiroNome } from "./formatacao"
import { PrecisaDeVoce } from "./PrecisaDeVoce"
import { ProvedorDeMovimento } from "./ProvedorDeMovimento"
import {
  atualizarPendencias,
  contarNovos,
  enderecoDoFiltro,
  juntarNoFim,
  juntarNoTopo,
  passaNoFiltro,
  type Filtro,
} from "./regras"
import { RelogioDoFeed } from "./relogio"

const LIMITE = 20
// Com filtro, menos posts de cada página aparecem: pede páginas maiores para encher a tela mais rápido
const LIMITE_COM_FILTRO = 50
const INTERVALO_DE_NOVOS_MS = 60_000
const TEMPO_DO_DESTAQUE_MS = 2500

export interface FeedDaFamiliaProps {
  /** "Boa tarde, Marcos" e "sexta-feira, 1 de janeiro", montados no servidor */
  saudacao: string
  hoje: string
  escola: string | null
  paginaInicial: PaginaDoFeed
  precisaInicial: Pendencias
  filhos: FilhoDoFiltro[]
  filtroInicial: Filtro
  /** Instante em que o servidor montou a página (tempo relativo igual no servidor e no navegador) */
  agora: number
}

// O feed do responsável: "Precisa de você", filtros e a linha do tempo com rolagem contínua.
export function FeedDaFamilia(props: FeedDaFamiliaProps) {
  return (
    <ProvedorDeMovimento>
      <RelogioDoFeed agoraInicial={props.agora}>
        <Feed {...props} />
      </RelogioDoFeed>
    </ProvedorDeMovimento>
  )
}

function Feed({ saudacao, hoje, escola, paginaInicial, precisaInicial, filhos, filtroInicial }: FeedDaFamiliaProps) {
  const router = useRouter()
  const menosMovimento = useReducedMotion()
  const [itens, setItens] = useState(paginaInicial.itens)
  const [cursor, setCursor] = useState(paginaInicial.proximoCursor)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial)
  const [precisaDoServidor, setPrecisaDoServidor] = useState(precisaInicial)
  const [destacado, setDestacado] = useState<string | null>(null)
  const [novos, setNovos] = useState(0)
  const [rolarPara, setRolarPara] = useState<ResumoDoPost | null>(null)
  // Cascata de entrada só nos posts que vieram do servidor, antes de a pessoa mexer na tela
  const [primeiraCarga, setPrimeiraCarga] = useState(true)
  const [chavesIniciais] = useState(() => new Set(paginaInicial.itens.map((i) => i.chave)))
  const sentinela = useRef<HTMLDivElement>(null)
  const topoDaLista = useRef<HTMLDivElement>(null)
  const [sentinelaVisivel, setSentinelaVisivel] = useState(false)

  const visiveis = useMemo(() => itens.filter((item) => passaNoFiltro(item, filtro)), [itens, filtro])
  // O que já foi resolvido aqui (ciente, presença) sai do bloco na hora, sem esperar o servidor
  const precisa = useMemo(() => itens.reduce(atualizarPendencias, precisaDoServidor), [itens, precisaDoServidor])
  const comFiltro = filtro.tipo !== null || filtro.filho !== null

  const atualizarPost = useCallback<AtualizarPost>((chave, atualizar) => {
    setItens((anteriores) => anteriores.map((item) => (item.chave === chave ? atualizar(item) : item)))
  }, [])

  // --- Rolagem contínua ---
  const carregarMais = useCallback(async () => {
    if (!cursor || carregando) return
    setCarregando(true)
    setErro(null)
    setPrimeiraCarga(false)
    try {
      const pagina = await api.buscarPagina({ cursor, limite: comFiltro ? LIMITE_COM_FILTRO : LIMITE })
      setItens((anteriores) => juntarNoFim(anteriores, pagina.itens))
      setCursor(pagina.proximoCursor)
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar mais posts")
    } finally {
      setCarregando(false)
    }
  }, [cursor, carregando, comFiltro])

  useEffect(() => {
    const elemento = sentinela.current
    if (!elemento) return
    const observador = new IntersectionObserver(([entrada]) => setSentinelaVisivel(entrada.isIntersecting), {
      rootMargin: "0px 0px 800px 0px",
    })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])

  // O fim da lista está perto: busca a próxima página (e de novo, se o filtro deixou a tela vazia)
  useEffect(() => {
    if (sentinelaVisivel && cursor && !carregando && !erro) void carregarMais()
  }, [sentinelaVisivel, cursor, carregando, erro, carregarMais])

  // --- Novos posts: olha a cada minuto e quando a pessoa volta para a aba ---
  const itensRef = useRef(itens)
  useEffect(() => {
    itensRef.current = itens
  }, [itens])
  useEffect(() => {
    let ativo = true
    const olhar = async () => {
      if (document.visibilityState !== "visible") return
      try {
        const amostra = await api.buscarPagina({ limite: 5 })
        if (ativo) setNovos(contarNovos(itensRef.current, amostra.itens))
      } catch {
        // Sem rede: tenta na próxima
      }
    }
    const relogio = setInterval(olhar, INTERVALO_DE_NOVOS_MS)
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return
      void olhar()
      api.buscarPrecisaDeVoce().then((dados) => ativo && setPrecisaDoServidor(dados), () => {})
    }
    document.addEventListener("visibilitychange", aoVoltar)
    return () => {
      ativo = false
      clearInterval(relogio)
      document.removeEventListener("visibilitychange", aoVoltar)
    }
  }, [])
  const mostrarNovos = async () => {
    try {
      const pagina = await api.buscarPagina({ limite: LIMITE })
      setPrimeiraCarga(false)
      const { itens: juntos, recomecou } = juntarNoTopo(itensRef.current, pagina.itens)
      setItens(juntos)
      if (recomecou) setCursor(pagina.proximoCursor)
      setNovos(0)
      window.scrollTo({ top: 0, behavior: menosMovimento ? "auto" : "smooth" })
      api.buscarPrecisaDeVoce().then(setPrecisaDoServidor, () => {})
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os posts novos")
    }
  }

  // --- Filtros: refletem no endereço (voltar e compartilhar funcionam) ---
  const mudarFiltro = (novo: Filtro) => {
    setPrimeiraCarga(false)
    setFiltro(novo)
    window.history.replaceState(null, "", enderecoDoFiltro(window.location.pathname, novo))
    // Se a pessoa já desceu, volta ao começo da lista para ver o resultado
    const topo = topoDaLista.current
    if (topo && topo.getBoundingClientRect().top < 0) {
      window.scrollTo({ top: window.scrollY + topo.getBoundingClientRect().top - 128, behavior: "auto" })
    }
  }

  // --- "Precisa de você" leva ao post: rola até ele e acende; se não está carregado, abre a página dele ---
  const abrirPost = (resumo: ResumoDoPost) => {
    const carregado = itens.find((item) => item.chave === resumo.chave)
    if (!carregado) {
      router.push(hrefDoPost(resumo))
      return
    }
    if (!passaNoFiltro(carregado, filtro)) mudarFiltro({ tipo: null, filho: null })
    setRolarPara(resumo)
  }

  useEffect(() => {
    if (!rolarPara) return
    const elemento = document.getElementById(idDoCartao(rolarPara))
    if (!elemento) return
    elemento.scrollIntoView({ behavior: menosMovimento ? "auto" : "smooth", block: "center" })
    elemento.focus({ preventScroll: true })
    setDestacado(chaveDoPost(rolarPara.origem, rolarPara.id))
    setRolarPara(null)
    const relogio = setTimeout(() => setDestacado(null), TEMPO_DO_DESTAQUE_MS)
    return () => clearTimeout(relogio)
  }, [rolarPara, visiveis, menosMovimento])

  const semFilhos = filhos.length === 0
  const listaVazia = itens.length === 0 && !cursor
  const filtroVazio = !listaVazia && visiveis.length === 0 && !cursor
  const acabou = !cursor && visiveis.length > 0

  return (
    <div className="mx-auto w-full max-w-[640px] lg:grid lg:max-w-[992px] lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_auto_1fr] lg:gap-x-8">
      <header className="pb-4 lg:col-start-1 lg:row-start-1">
        <h1 className="text-2xl font-semibold tracking-tight">{saudacao}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground first-letter:uppercase">
          {hoje}
          {escola && <span className="hidden sm:inline"> · {escola}</span>}
        </p>
      </header>

      <aside
        aria-label="Resumo da família"
        className="mb-3 space-y-4 empty:hidden lg:sticky lg:top-20 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mb-0 lg:self-start"
      >
        {/* Sem filhos e sem posts, "Tudo em dia" só repetiria o vazio */}
        {!(semFilhos && listaVazia) && <PrecisaDeVoce precisa={precisa} aoAbrir={abrirPost} />}
        {filhos.length > 0 && (
          <SeusFilhos
            filhos={filhos}
            filhoAtivo={filtro.filho}
            aoEscolher={(id) => mudarFiltro({ ...filtro, filho: filtro.filho === id ? null : id })}
            className="hidden lg:block"
          />
        )}
      </aside>

      {!listaVazia && (
        <div className="sticky top-14 z-20 -mx-4 bg-background/85 py-2.5 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 md:-mx-6 lg:col-start-1 lg:row-start-2 lg:mx-0">
          <FiltrosDoFeed filtro={filtro} filhos={filhos} aoMudar={mudarFiltro} />
        </div>
      )}

      <section aria-labelledby="titulo-do-feed" className="relative mt-1 lg:col-start-1 lg:row-start-3">
        <h2 id="titulo-do-feed" className="sr-only">
          Publicações da escola
        </h2>
        <div ref={topoDaLista} />

        {/* Posts novos chegaram enquanto a pessoa lia */}
        <AnimatePresence>
          {novos > 0 && (
            <motion.div
              className="pointer-events-none sticky top-28 z-10 flex h-0 justify-center"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={MOLA.suave}
            >
              <button
                type="button"
                onClick={mostrarNovos}
                className="pointer-events-auto mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground shadow-lg shadow-brand/25 outline-none hover:bg-brand-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
                {novos === 1 ? "1 post novo" : `${novos} posts novos`}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {listaVazia ? (
          semFilhos ? (
            <EstadoVazio
              icone={Users}
              titulo="Nenhum aluno ligado à sua conta"
              descricao="Peça à secretaria da escola para ligar o seu cadastro ao do seu filho. Aí os comunicados, as lições e os eventos aparecem aqui."
              nivelDoTitulo={3}
            />
          ) : (
            <EstadoVazio
              icone={Newspaper}
              titulo="Nada publicado ainda"
              descricao="Quando a escola publicar comunicados, lições e eventos, eles aparecem aqui. Você também recebe cada aviso pelo WhatsApp."
              nivelDoTitulo={3}
            />
          )
        ) : (
          <div role="feed" aria-busy={carregando} aria-labelledby="titulo-do-feed" className="space-y-3">
            {visiveis.map((item, indice) => {
              const doServidor = primeiraCarga && chavesIniciais.has(item.chave)
              return (
                <motion.div
                  key={item.chave}
                  variants={ENTRADA_DO_CARTAO}
                  initial={doServidor ? false : "oculto"}
                  whileInView="visivel"
                  viewport={{ once: true, amount: 0.1 }}
                  className={doServidor ? ENTRADA_CSS : undefined}
                  style={doServidor ? estiloDaEntradaCss(indice) : undefined}
                >
                  <CartaoDoPost
                    item={item}
                    aoAtualizar={atualizarPost}
                    destacado={destacado === item.chave}
                    posicaoNoFeed={indice + 1}
                    totalNoFeed={cursor ? undefined : visiveis.length}
                  />
                </motion.div>
              )
            })}
          </div>
        )}

        {filtroVazio && (
          <EstadoVazio
            tom="neutro"
            icone={filtro.tipo ? APARENCIA_DO_TIPO[filtro.tipo].icone : Newspaper}
            titulo={tituloDoFiltroVazio(filtro, filhos)}
            descricao="Troque o filtro para ver as outras publicações."
            acao={{ rotulo: "Ver tudo", onClick: () => mudarFiltro({ tipo: null, filho: null }) }}
            nivelDoTitulo={3}
          />
        )}

        {/* Carregando a próxima página */}
        {cursor && !erro && <EsqueletoDeCartoes quantidade={visiveis.length === 0 ? 3 : 2} className="mt-3" />}
        {carregando && (
          <p role="status" className="sr-only">
            Carregando mais posts…
          </p>
        )}

        {erro && (
          <div role="alert" className="mt-3 flex flex-col items-center gap-3 rounded-2xl border border-dashed px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">{erro}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setErro(null)}>
              <RotateCw aria-hidden="true" />
              Tentar de novo
            </Button>
          </div>
        )}

        {acabou && (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-success-50 text-success-600" aria-hidden="true">
              <CheckCircle2 className="size-5" />
            </span>
            <p className="text-sm font-medium">Você viu tudo</p>
            <p className="text-xs text-muted-foreground">
              {plural(visiveis.length, "publicação", "publicações")}
              {comFiltro ? " com este filtro" : " da escola até aqui"}.
            </p>
          </div>
        )}

        <div ref={sentinela} aria-hidden="true" className="h-px" />
      </section>
    </div>
  )
}

const NADA_DO_TIPO: Record<TipoDoPost, string> = {
  COMUNICADO: "Nenhum comunicado",
  LICAO: "Nenhuma lição",
  EVENTO: "Nenhum evento",
  RECADO: "Nenhum recado",
}

function tituloDoFiltroVazio(filtro: Filtro, filhos: FilhoDoFiltro[]): string {
  const filho = filhos.find((f) => f.id === filtro.filho)
  const nada = filtro.tipo ? NADA_DO_TIPO[filtro.tipo] : "Nenhuma publicação"
  return filho ? `${nada} para ${primeiroNome(filho.nome)}` : `${nada} por aqui`
}

function SeusFilhos({
  filhos,
  filhoAtivo,
  aoEscolher,
  className,
}: {
  filhos: FilhoDoFiltro[]
  filhoAtivo: string | null
  aoEscolher: (id: string) => void
  className?: string
}) {
  return (
    <section aria-labelledby="titulo-seus-filhos" className={cn("rounded-2xl border bg-card p-1.5", className)}>
      <div className="flex items-center justify-between px-2.5 pt-2 pb-1">
        <h2 id="titulo-seus-filhos" className="text-[15px] font-semibold">
          {filhos.length === 1 ? "Seu filho" : "Seus filhos"}
        </h2>
        <Link
          href="/parents/children"
          className="flex items-center gap-0.5 rounded-sm text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          Detalhes
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      <ul>
        {filhos.map((filho) => {
          const ativo = filhoAtivo === filho.id
          return (
            <li key={filho.id}>
              <button
                type="button"
                aria-pressed={ativo}
                onClick={() => aoEscolher(filho.id)}
                disabled={filhos.length === 1}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default",
                  ativo ? "bg-muted" : "enabled:hover:bg-muted",
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-highlight-100 text-xs font-semibold text-highlight-800"
                >
                  {iniciais(filho.nome)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{filho.nome}</span>
                  <span className="block truncate text-xs text-muted-foreground">{filho.turma ?? "Sem turma"}</span>
                </span>
                {filhos.length > 1 && (
                  <span className={cn("text-xs font-medium", ativo ? "text-foreground" : "text-muted-foreground")}>
                    {ativo ? "Filtrando" : "Filtrar"}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
