"use client"

// Painel de interações de um post, do lado da escola (GET /api/feed/<origem>/<id>/interacoes):
// a confirmação de presença (números, por turma, por aluno, exportar a lista e lembrar quem não
// respondeu) e as reações (quantas de cada e quem reagiu). Aparece no detalhe do comunicado, no
// detalhe da atividade e no acompanhamento. Só a escola vê.
import { useId } from "react"
import { AlertTriangle, CalendarClock, Download, Lock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EstadoVazio } from "@/components/ui/estado-vazio"
import { EsqueletoDeTela } from "@/components/ui/esqueletos"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import type { ItemDoFeedDaEscola, OrigemDoPost, ResumoDePresenca } from "@/lib/feed/tipos"
import { CartoesDePresenca } from "./CartoesDePresenca"
import { ListaDePresenca } from "./ListaDePresenca"
import { ReacoesDoPost } from "./ReacoesDoPost"
import { TabelaPorTurma } from "./TabelaPorTurma"
import { useLembreteDePresenca } from "./LembreteDePresenca"
import { useInteracoesDoPost } from "./useInteracoesDoPost"
import { numerosDaPresenca, situacaoDaPresenca } from "./regras"

interface PainelDeInteracoesProps {
  origem: OrigemDoPost
  id: string
  /** O post, quando a tela já tem (acompanhamento): não busca de novo */
  item?: ItemDoFeedDaEscola | null
  className?: string
}

function EsqueletoDoPainel() {
  return (
    <EsqueletoDeTela rotulo="Carregando as interações…" className="space-y-4">
      <div aria-hidden="true" className="space-y-4">
        <Skeleton className="h-4 w-48" />
        <div className="grid grid-cols-2 gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-52 rounded-md" />
          <Skeleton className="h-8 w-32 rounded-md" />
        </div>
        <Skeleton className="h-40 rounded-lg" />
      </div>
    </EsqueletoDeTela>
  )
}

function Subtitulo({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h4 id={id} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </h4>
  )
}

function SecaoDePresenca({
  origem,
  id,
  presenca,
  agora,
  onAtualizar,
}: {
  origem: OrigemDoPost
  id: string
  presenca: ResumoDePresenca
  agora: Date
  onAtualizar: () => void
}) {
  const ids = useId()
  const situacao = situacaoDaPresenca(presenca.prazo, agora)
  const numeros = numerosDaPresenca(presenca.totais)
  const lembrete = useLembreteDePresenca({ origem, id, presenca, agora, onEnviado: onAtualizar })
  const variasTurmas = presenca.porTurma.length > 1

  return (
    <section aria-labelledby={`${ids}-titulo`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 id={`${ids}-titulo`} className="text-sm font-semibold">
          Confirmação de presença
        </h3>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
            situacao.encerrada ? "bg-muted text-muted-foreground" : "bg-success-50 text-success-800 ring-1 ring-success-200 ring-inset",
          )}
        >
          {situacao.encerrada ? <Lock aria-hidden="true" className="size-3" /> : <CalendarClock aria-hidden="true" className="size-3" />}
          {situacao.texto}
        </span>
      </div>

      <CartoesDePresenca numeros={numeros} />

      {/* Painel estreito (aba do comunicado): os dois botões um embaixo do outro, na largura toda */}
      <div className="grid gap-2 @md:flex @md:flex-wrap">
        {lembrete.botao}
        <Button asChild variant="outline" size="sm">
          <a href={`/api/feed/${origem}/${encodeURIComponent(id)}/presenca.csv`} download>
            <Download aria-hidden="true" />
            Exportar lista
          </a>
        </Button>
      </div>
      {lembrete.situacao}
      {lembrete.dialogo}

      {variasTurmas && (
        <div className="space-y-2 pt-2">
          <Subtitulo id={`${ids}-turmas`}>Por turma</Subtitulo>
          <TabelaPorTurma turmas={presenca.porTurma} idDoTitulo={`${ids}-turmas`} />
        </div>
      )}

      <div className="space-y-2 pt-2">
        <Subtitulo id={`${ids}-alunos`}>Por aluno</Subtitulo>
        <ListaDePresenca alunos={presenca.alunos} agora={agora} mostrarTurma={variasTurmas} />
      </div>
    </section>
  )
}

export function PainelDeInteracoes({ origem, id, item: itemDaTela, className }: PainelDeInteracoesProps) {
  const { carregando, erro, interacoes, item, atualizadoEm, recarregar } = useInteracoesDoPost(origem, id, itemDaTela)

  if (!interacoes || !atualizadoEm) {
    if (carregando) return <EsqueletoDoPainel />
    return (
      <EstadoVazio
        tom="neutro"
        tamanho="compacto"
        icone={AlertTriangle}
        titulo="Não foi possível carregar as interações"
        descricao={erro ?? undefined}
        acao={{ rotulo: "Tentar de novo", onClick: () => void recarregar() }}
      />
    )
  }

  const { presenca, reacoes } = interacoes
  return (
    <div data-slot="painel-de-interacoes" className={cn("@container space-y-8", className)}>
      {presenca && (
        <SecaoDePresenca origem={origem} id={id} presenca={presenca} agora={atualizadoEm} onAtualizar={() => void recarregar(true)} />
      )}
      <ReacoesDoPost reacoes={reacoes} permitidas={item?.reacoes.permitidas ?? true} agora={atualizadoEm} />
      {/* Só comunicado e evento podem pedir presença: na lição e no recado o aviso seria ruído */}
      {!presenca && (item?.tipo === "COMUNICADO" || item?.tipo === "EVENTO") && (
        <p className="text-xs text-muted-foreground">Este post não pede confirmação de presença.</p>
      )}
    </div>
  )
}
