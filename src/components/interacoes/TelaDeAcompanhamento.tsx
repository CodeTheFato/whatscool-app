"use client"

// Acompanhamento (secretaria e professor): os posts mais recentes com os números de cada um
// (leram, reações, presença), pelo GET /api/feed/escola. Filtra por turma (o professor vê só as
// dele), carrega mais pelo cursor e abre o painel de interações do post num painel lateral.
import { useCallback, useEffect, useRef, useState } from "react"
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  Loader2,
  Megaphone,
  Plus,
  StickyNote,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EstadoVazio } from "@/components/ui/estado-vazio"
import { EsqueletoDeTabela, EsqueletoDeTela } from "@/components/ui/esqueletos"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import type { ItemDoFeedDaEscola, PaginaDoFeedDaEscola, TipoDoPost } from "@/lib/feed/tipos"
import { PainelDeInteracoes } from "./PainelDeInteracoes"
import { ROTULO_DO_TIPO, leitura, plural, publicoDoPost, quandoFoi, reacoesEmOrdem } from "./regras"

const TODAS = "todas"
const POR_PAGINA = 20

const ESTILO_DO_TIPO: Record<TipoDoPost, { icone: LucideIcon; fundo: string; cor: string }> = {
  COMUNICADO: { icone: Megaphone, fundo: "bg-brand-50", cor: "text-brand-600" },
  LICAO: { icone: BookOpen, fundo: "bg-warning-50", cor: "text-warning-600" },
  RECADO: { icone: StickyNote, fundo: "bg-info-50", cor: "text-info-600" },
  EVENTO: { icone: CalendarDays, fundo: "bg-highlight-50", cor: "text-highlight-600" },
}

// Mesmas colunas no cabeçalho e nas linhas (a partir de md)
const COLUNAS = "md:grid-cols-[minmax(0,1fr)_11rem_7rem_12rem_1rem]"

interface TelaDeAcompanhamentoProps {
  papel: "SECRETARY" | "TEACHER"
  /** As turmas do filtro: a escola toda (secretaria) ou as do professor */
  turmas: { id: string; nome: string }[]
}

function IconeDoTipo({ tipo, className }: { tipo: TipoDoPost; className?: string }) {
  const { icone: Icone, fundo, cor } = ESTILO_DO_TIPO[tipo]
  return (
    <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", fundo, className)}>
      <Icone className={cn("size-4", cor)} />
    </span>
  )
}

function MedidorDeLeitura({ pct, className }: { pct: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("block h-1.5 w-full overflow-hidden rounded-full bg-brand-100", className)}>
      <span className="block h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
    </span>
  )
}

function Metrica({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-1 block text-[11px] font-medium tracking-wide text-muted-foreground uppercase md:sr-only">{rotulo}</span>
      {children}
    </div>
  )
}

function LinhaDoPost({ item, agora, onAbrir }: { item: ItemDoFeedDaEscola; agora: Date; onAbrir: () => void }) {
  const leu = leitura(item.resumo)
  const presenca = item.resumo.presenca
  const emojis = reacoesEmOrdem(item.reacoes.contagem).slice(0, 3)

  return (
    <li>
      <button
        type="button"
        onClick={onAbrir}
        className={cn(
          "group grid w-full gap-3 px-4 py-4 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset md:items-center md:gap-6 md:px-6",
          COLUNAS,
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <IconeDoTipo tipo={item.tipo} />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{item.titulo}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground/80">{ROTULO_DO_TIPO[item.tipo]}</span>
              <span aria-hidden="true">·</span>
              <span>{publicoDoPost(item)}</span>
              <span aria-hidden="true">·</span>
              <span>{quandoFoi(item.publicadoEm, agora)}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,1.35fr)] gap-3 rounded-lg bg-muted/40 p-3 md:contents">
          <Metrica rotulo="Leitura">
            <span className="block text-sm">
              <span className="font-semibold tabular-nums">{leu.texto}</span> <span className="text-muted-foreground">leram</span>
            </span>
            <MedidorDeLeitura pct={leu.pct} className="mt-1.5" />
          </Metrica>
          <Metrica rotulo="Reações">
            {item.reacoes.permitidas ? (
              <span className="flex items-center gap-1.5 text-sm">
                {emojis.length > 0 && (
                  <span aria-hidden="true" className="tracking-tight">
                    {emojis.map((r) => r.emoji).join("")}
                  </span>
                )}
                <span className={cn("font-semibold tabular-nums", item.resumo.reacoes === 0 && "font-normal text-muted-foreground")}>
                  {item.resumo.reacoes}
                </span>
                <span className="sr-only">{item.resumo.reacoes === 1 ? "reação" : "reações"}</span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Sem reações</span>
            )}
          </Metrica>
          <Metrica rotulo="Presença">
            {presenca ? (
              <>
                <span className="block text-sm">
                  <span className="font-semibold tabular-nums">{presenca.vao}</span> {presenca.vao === 1 ? "vai" : "vão"}
                  <span className="text-muted-foreground"> · </span>
                  <span className="font-semibold tabular-nums">{presenca.naoVao}</span> {presenca.naoVao === 1 ? "não vai" : "não vão"}
                </span>
                <span className="block text-xs text-muted-foreground">{presenca.semResposta} sem resposta</span>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">Não pede</span>
            )}
          </Metrica>
        </div>

        <ChevronRight aria-hidden="true" className="hidden size-4 text-muted-foreground transition-colors group-hover:text-foreground md:block" />
      </button>
    </li>
  )
}

export function TelaDeAcompanhamento({ papel, turmas }: TelaDeAcompanhamentoProps) {
  const [turma, setTurma] = useState(TODAS)
  const [itens, setItens] = useState<ItemDoFeedDaEscola[]>([])
  const [proximoCursor, setProximoCursor] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<"carregando" | "pronto" | "erro">("carregando")
  const [erro, setErro] = useState<string | null>(null)
  const [carregandoMais, setCarregandoMais] = useState(false)
  // O "agora" das datas ("Hoje às 09:30"): a hora em que a lista chegou
  const [agora, setAgora] = useState<Date | null>(null)
  // O post aberto fica guardado enquanto o painel fecha, para ele não esvaziar na animação
  const [selecionado, setSelecionado] = useState<ItemDoFeedDaEscola | null>(null)
  const [painelAberto, setPainelAberto] = useState(false)
  const pedido = useRef(0)

  const buscar = useCallback(
    async (cursor: string | null): Promise<PaginaDoFeedDaEscola> => {
      const params = new URLSearchParams({ limite: String(POR_PAGINA) })
      if (turma !== TODAS) params.set("turma", turma)
      if (cursor) params.set("cursor", cursor)
      const resposta = await fetch(`/api/feed/escola?${params}`, { cache: "no-store" })
      const corpo = await resposta.json().catch(() => null)
      if (!resposta.ok) throw new Error((corpo && typeof corpo.error === "string" && corpo.error) || "Não foi possível carregar os posts")
      return corpo as PaginaDoFeedDaEscola
    },
    [turma],
  )

  const carregarPrimeira = useCallback(async () => {
    const numero = ++pedido.current
    setSituacao("carregando")
    setErro(null)
    try {
      const pagina = await buscar(null)
      if (numero !== pedido.current) return
      setItens(pagina.itens)
      setProximoCursor(pagina.proximoCursor)
      setAgora(new Date())
      setSituacao("pronto")
    } catch (e) {
      if (numero !== pedido.current) return
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os posts")
      setSituacao("erro")
    }
  }, [buscar])

  useEffect(() => {
    void carregarPrimeira()
  }, [carregarPrimeira])

  async function carregarMais() {
    if (!proximoCursor) return
    const numero = pedido.current
    setCarregandoMais(true)
    try {
      const pagina = await buscar(proximoCursor)
      if (numero !== pedido.current) return
      setItens((atuais) => {
        const chaves = new Set(atuais.map((i) => i.chave))
        return [...atuais, ...pagina.itens.filter((i) => !chaves.has(i.chave))]
      })
      setProximoCursor(pagina.proximoCursor)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar mais posts")
    } finally {
      setCarregandoMais(false)
    }
  }

  function abrir(item: ItemDoFeedDaEscola) {
    setSelecionado(item)
    setPainelAberto(true)
  }

  const doProfessor = papel === "TEACHER"
  const comTurma = turma !== TODAS

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Acompanhamento</h1>
          <p className="mt-1 text-muted-foreground">
            {doProfessor
              ? "Quem leu, reagiu e confirmou presença nos posts das suas turmas."
              : "Quem leu, reagiu e confirmou presença nos comunicados e atividades da escola."}
          </p>
        </div>
        <div className="w-full space-y-1.5 md:w-64">
          <Label htmlFor="acompanhamento-turma" className="text-xs text-muted-foreground">
            Turma
          </Label>
          <Select value={turma} onValueChange={setTurma}>
            <SelectTrigger id="acompanhamento-turma" className="w-full bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>{doProfessor ? "Todas as minhas turmas" : "Todas as turmas"}</SelectItem>
              {turmas.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {situacao === "carregando" && (
        <EsqueletoDeTela rotulo="Carregando os posts…">
          <EsqueletoDeTabela linhas={6} colunas={4} />
        </EsqueletoDeTela>
      )}

      {situacao === "erro" && (
        <EstadoVazio
          tom="neutro"
          icone={AlertTriangle}
          titulo="Não foi possível carregar os posts"
          descricao={erro ?? undefined}
          acao={{ rotulo: "Tentar de novo", onClick: () => void carregarPrimeira() }}
          nivelDoTitulo={2}
        />
      )}

      {situacao === "pronto" && agora && itens.length === 0 && (
        <EstadoVazio
          icone={ChartColumn}
          titulo={comTurma ? "Nenhum post para esta turma ainda" : "Nenhum post publicado ainda"}
          descricao="Quando a escola publicar comunicados, lições, recados ou eventos para as famílias, você acompanha aqui quem leu, reagiu e confirmou presença."
          acao={
            doProfessor
              ? { rotulo: "Nova atividade", href: "/teacher/activities", icone: Plus }
              : { rotulo: "Novo comunicado", href: "/secretary/communication", icone: Megaphone }
          }
          acaoSecundaria={comTurma ? { rotulo: "Ver todas as turmas", onClick: () => setTurma(TODAS) } : undefined}
          nivelDoTitulo={2}
        />
      )}

      {situacao === "pronto" && agora && itens.length > 0 && (
        <>
          <Card className="gap-0 overflow-hidden py-0">
            <div
              aria-hidden="true"
              className={cn("hidden border-b bg-muted/40 px-6 py-2.5 text-xs font-medium text-muted-foreground md:grid md:gap-6", COLUNAS)}
            >
              <span>Post</span>
              <span>Leitura</span>
              <span>Reações</span>
              <span>Presença</span>
              <span />
            </div>
            <ul aria-label="Posts publicados" className="divide-y">
              {itens.map((item) => (
                <LinhaDoPost key={item.chave} item={item} agora={agora} onAbrir={() => abrir(item)} />
              ))}
            </ul>
          </Card>

          <div className="flex flex-col items-center gap-2">
            {proximoCursor ? (
              <Button type="button" variant="outline" onClick={carregarMais} disabled={carregandoMais}>
                {carregandoMais && <Loader2 aria-hidden="true" className="animate-spin" />}
                {carregandoMais ? "Carregando…" : "Carregar mais"}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">
                {comTurma ? "Esses são todos os posts desta turma." : "Esses são todos os posts."}
              </p>
            )}
          </div>
        </>
      )}

      <p role="status" className="sr-only">
        {situacao === "pronto" ? plural(itens.length, "post na lista", "posts na lista") : ""}
      </p>

      <Sheet open={painelAberto} onOpenChange={setPainelAberto}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-2xl">
          {selecionado && agora ? (
            <>
              <SheetHeader className="gap-1 border-b px-6 py-5 pr-12">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <IconeDoTipo tipo={selecionado.tipo} className="size-6 rounded-md [&_svg]:size-3.5" />
                  <span className="font-medium text-foreground/80">{ROTULO_DO_TIPO[selecionado.tipo]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{publicoDoPost(selecionado)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{quandoFoi(selecionado.publicadoEm, agora)}</span>
                </div>
                <SheetTitle className="text-lg leading-snug">{selecionado.titulo}</SheetTitle>
                <SheetDescription>Publicado por {selecionado.autor.nome}</SheetDescription>
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      <span className="font-medium text-foreground">{selecionado.resumo.leram}</span> de{" "}
                      {plural(selecionado.resumo.destinatarios, "responsável leu", "responsáveis leram")}
                    </span>
                    <span className="tabular-nums">{leitura(selecionado.resumo).pct}%</span>
                  </div>
                  <MedidorDeLeitura pct={leitura(selecionado.resumo).pct} />
                </div>
              </SheetHeader>
              <div className="px-6 py-6">
                <PainelDeInteracoes key={selecionado.chave} origem={selecionado.origem} id={selecionado.id} item={selecionado} />
              </div>
            </>
          ) : (
            <>
              <SheetTitle className="sr-only">Interações do post</SheetTitle>
              <SheetDescription className="sr-only">Escolha um post na lista.</SheetDescription>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
