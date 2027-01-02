import { Suspense } from "react"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { FeedDoResponsavel } from "@/lib/feed/responsavel"
import { getFilhosDoResponsavel } from "@/lib/queries/dashboard"
import { NOME_DO_PRODUTO } from "@/lib/marca"
import { FeedDaFamilia } from "@/components/feed/FeedDaFamilia"
import { EsqueletoDoFeed } from "@/components/feed/EsqueletoDoFeed"
import { formatarDiaPorExtenso, primeiroNome, saudacao } from "@/components/feed/formatacao"
import { lerTipoDoFiltro } from "@/components/feed/regras"

export const metadata = { title: `Início · ${NOME_DO_PRODUTO}` }

type Busca = Promise<Record<string, string | string[] | undefined>>

// Início do responsável: o feed da escola (docs/domain/feed.md).
// O esqueleto aparece na hora (Suspense aqui, e não um loading.tsx na pasta, que valeria também para
// Calendário, Conversas e Filhos); a primeira página, o "Precisa de você" e os filhos chegam prontos
// do servidor, e o resto da lista vem pela API enquanto a pessoa rola.
export default function InicioDoResponsavel({ searchParams }: { searchParams: Busca }) {
  return (
    <Suspense fallback={<EsqueletoDoFeed />}>
      <Feed searchParams={searchParams} />
    </Suspense>
  )
}

async function Feed({ searchParams }: { searchParams: Busca }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId || session.user.role !== "PARENT") redirect("/login")
  const usuario = { id: session.user.id, schoolId: session.user.schoolId }

  const [busca, { pagina, precisa, filhos, agora }] = await Promise.all([searchParams, carregarFeed(usuario)])
  const filhoDaBusca = typeof busca.filho === "string" ? busca.filho : null

  return (
    <FeedDaFamilia
      saudacao={`${saudacao(agora)}, ${primeiroNome(session.user.name ?? "")}`}
      hoje={formatarDiaPorExtenso(agora)}
      escola={session.user.schoolName ?? null}
      paginaInicial={pagina}
      precisaInicial={precisa}
      filhos={filhos.map((f) => ({ id: f.id, nome: f.nome, turma: f.turma?.name ?? null }))}
      filtroInicial={{
        tipo: lerTipoDoFiltro(busca.tipo),
        filho: filhos.some((f) => f.id === filhoDaBusca) ? filhoDaBusca : null,
      }}
      agora={agora}
    />
  )
}

async function carregarFeed(usuario: { id: string; schoolId: string }) {
  const [pagina, precisa, filhos] = await Promise.all([
    FeedDoResponsavel.pagina(usuario, { limite: "20" }),
    FeedDoResponsavel.precisaDeVoce(usuario),
    getFilhosDoResponsavel(usuario.schoolId, usuario.id),
  ])
  // O instante da montagem vai junto: o navegador começa do mesmo "agora" (tempo relativo sem diferença)
  return { pagina, precisa, filhos, agora: Date.now() }
}
