// Esqueletos de carregamento: blocos cinza no formato da tela que vai abrir.
// Monte a tela dentro de <EsqueletoDeTela>, que avisa "Carregando" uma vez para leitores de tela;
// os blocos em si são decorativos (aria-hidden) e não repetem o aviso.
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

function Cartao({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-xl border bg-card shadow-sm", className)}>{children}</div>
}

/** Envolve um esqueleto de tela inteira: role="status" com o texto para leitores de tela */
export function EsqueletoDeTela({
  rotulo = "Carregando…",
  className,
  children,
}: {
  rotulo?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div role="status" aria-busy="true" className={cn("space-y-6", className)}>
      <span className="sr-only">{rotulo}</span>
      {children}
    </div>
  )
}

/** Título, descrição e, à direita, os botões da tela */
export function EsqueletoDeCabecalho({
  acoes = 0,
  comIcone = false,
  className,
}: {
  acoes?: number
  comIcone?: boolean
  className?: string
}) {
  return (
    <div aria-hidden="true" className={cn("flex flex-wrap items-center justify-between gap-4", className)}>
      <div className="flex items-center gap-3">
        {comIcone && <Skeleton className="size-12 rounded-xl" />}
        <div className="space-y-2">
          <Skeleton className="h-8 w-48 sm:w-64" />
          <Skeleton className="h-4 w-64 max-w-[70vw] sm:w-80" />
        </div>
      </div>
      {acoes > 0 && (
        <div className="flex gap-2">
          {Array.from({ length: acoes }, (_, i) => (
            <Skeleton key={i} className="h-9 w-36 rounded-md" />
          ))}
        </div>
      )}
    </div>
  )
}

/** Cartões de números (os resumos no topo dos painéis e listas) */
export function EsqueletoDeCartoes({
  quantidade = 4,
  compacto = false,
  className,
}: {
  quantidade?: number
  /** Ícone ao lado do número, numa linha só (resumos de Alunos e Professores) */
  compacto?: boolean
  className?: string
}) {
  const colunas: Record<number, string> = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
  }
  return (
    <div aria-hidden="true" className={cn("grid gap-4", colunas[quantidade] ?? "sm:grid-cols-2 lg:grid-cols-4", className)}>
      {Array.from({ length: quantidade }, (_, i) =>
        compacto ? (
          <Cartao key={i} className="flex items-center gap-4 p-4">
            <Skeleton className="size-10 rounded-lg" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-12" />
              <Skeleton className="h-3 w-24" />
            </div>
          </Cartao>
        ) : (
          <Cartao key={i} className="space-y-5 p-6">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="size-8 rounded-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-7 w-14" />
              <Skeleton className="h-3 w-28" />
            </div>
          </Cartao>
        ),
      )}
    </div>
  )
}

/** Barra de busca e filtros */
export function EsqueletoDeFiltros({ filtros = 2, className }: { filtros?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-3 sm:flex-row sm:items-center", className)}>
      <Skeleton className="h-9 w-full rounded-md sm:max-w-sm" />
      <div className="flex gap-3">
        {Array.from({ length: filtros }, (_, i) => (
          <Skeleton key={i} className="h-9 w-36 rounded-md" />
        ))}
      </div>
    </div>
  )
}

// Larguras fixas (e não aleatórias): o HTML do servidor e o do navegador precisam ser iguais
const LARGURAS = ["w-40", "w-32", "w-48", "w-36", "w-44", "w-28", "w-40", "w-36"]

/** Lista de itens com avatar, duas linhas de texto e um detalhe à direita, dentro de um cartão */
export function EsqueletoDeLista({
  linhas = 5,
  comAvatar = true,
  comTitulo = false,
  className,
}: {
  linhas?: number
  comAvatar?: boolean
  /** Título do cartão (ex.: "Últimos comunicados") */
  comTitulo?: boolean
  className?: string
}) {
  return (
    <Cartao className={cn("p-6", className)}>
      <div aria-hidden="true">
        {comTitulo && (
          <div className="mb-4 flex items-start justify-between">
            <div className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3 w-52" />
            </div>
            <Skeleton className="h-8 w-28 rounded-md" />
          </div>
        )}
        <div className="divide-y">
          {Array.from({ length: linhas }, (_, i) => (
            <div key={i} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              {comAvatar && <Skeleton className="size-9 shrink-0 rounded-full" />}
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className={cn("h-4", LARGURAS[i % LARGURAS.length])} />
                <Skeleton className="h-3 w-56 max-w-full" />
              </div>
              <Skeleton className="h-3 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </Cartao>
  )
}

/** Tabela com cabeçalho e linhas, opcionalmente com a barra de filtros em cima (dentro do mesmo cartão) */
export function EsqueletoDeTabela({
  linhas = 8,
  colunas = 5,
  comFiltros = false,
  comSelecao = false,
  className,
}: {
  linhas?: number
  colunas?: number
  comFiltros?: boolean
  /** Coluna de caixas de seleção à esquerda */
  comSelecao?: boolean
  className?: string
}) {
  const demais = Array.from({ length: Math.max(colunas - 1, 0) }, (_, i) => i)
  // No celular cabem só a primeira coluna e mais duas; as outras aparecem a partir de md
  const visibilidade = (i: number) => (i >= 2 ? "hidden md:block" : "")
  return (
    <Cartao className={cn("overflow-hidden", className)}>
      <div aria-hidden="true">
        {comFiltros && <EsqueletoDeFiltros className="border-b p-4" />}
        <div className="flex items-center gap-6 border-b bg-muted/40 px-4 py-3">
          {comSelecao && <Skeleton className="size-4 shrink-0 rounded" />}
          <div className="w-40 shrink-0 sm:w-56">
            <Skeleton className="h-3 w-24" />
          </div>
          {demais.map((i) => (
            <div key={i} className={cn("min-w-0 flex-1", visibilidade(i))}>
              <Skeleton className="h-3 w-16 max-w-full" />
            </div>
          ))}
        </div>
        {Array.from({ length: linhas }, (_, linha) => (
          <div key={linha} className="flex items-center gap-6 border-b px-4 py-3.5 last:border-b-0">
            {comSelecao && <Skeleton className="size-4 shrink-0 rounded" />}
            <div className="flex w-40 shrink-0 items-center gap-3 sm:w-56">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className={cn("h-4 max-w-32", LARGURAS[linha % LARGURAS.length])} />
            </div>
            {demais.map((i) => (
              <div key={i} className={cn("min-w-0 flex-1", visibilidade(i))}>
                <Skeleton className={cn("h-4 max-w-full", i % 2 ? "w-16" : "w-24")} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Cartao>
  )
}

/** Caixa de entrada: abas, busca e a lista de comunicados em cartões */
export function EsqueletoDeCaixaDeEntrada({ itens = 3, className }: { itens?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("space-y-4", className)}>
      <Cartao className="space-y-4 p-4">
        <Skeleton className="h-10 w-full rounded-md" />
        <div className="flex flex-wrap gap-2">
          {["w-16", "w-28", "w-20", "w-32", "w-28"].map((largura, i) => (
            <Skeleton key={i} className={cn("h-7 rounded-full", largura)} />
          ))}
        </div>
      </Cartao>
      {Array.from({ length: itens }, (_, i) => (
        <Cartao key={i} className="flex gap-4 p-6">
          <Skeleton className="size-12 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-5 w-28 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <Skeleton className={cn("h-5", LARGURAS[i % LARGURAS.length])} />
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-4/5" />
            </div>
            <div className="flex gap-4 border-t pt-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="ml-auto h-3 w-24" />
            </div>
          </div>
        </Cartao>
      ))}
    </div>
  )
}

/** Painel: cabeçalho, cartões de números e duas listas lado a lado */
export function EsqueletoDePainel({ rotulo = "Carregando o painel…", cartoes = 4 }: { rotulo?: string; cartoes?: number }) {
  return (
    <EsqueletoDeTela rotulo={rotulo}>
      <EsqueletoDeCabecalho />
      <EsqueletoDeCartoes quantidade={cartoes} />
      <div className="grid gap-6 lg:grid-cols-2">
        <EsqueletoDeLista linhas={5} comAvatar={false} comTitulo />
        <EsqueletoDeLista linhas={4} comTitulo />
      </div>
    </EsqueletoDeTela>
  )
}
