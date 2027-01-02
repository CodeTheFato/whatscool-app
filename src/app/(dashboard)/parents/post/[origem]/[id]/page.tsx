import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { FileQuestion } from "lucide-react"
import { authOptions } from "@/lib/auth"
import { ApiError } from "@/lib/api/errors"
import { FeedDoResponsavel } from "@/lib/feed/responsavel"
import { lerOrigem } from "@/lib/feed/regras"
import type { ItemDoFeed, OrigemDoPost } from "@/lib/feed/tipos"
import { NOME_DO_PRODUTO } from "@/lib/marca"
import { EstadoVazio } from "@/components/ui/estado-vazio"
import { LinkDeVolta, PaginaDoPost } from "@/components/feed/PaginaDoPost"

export const metadata = { title: `Post · ${NOME_DO_PRODUTO}` }

// Um post do feed: é aqui que o link do WhatsApp chega. Sem login, o proxy leva ao /login com a volta
// para cá (callbackUrl). Post que a família não vê (ou que não existe) mostra um aviso, sem dizer qual dos dois.
export default async function PaginaDoPostDoResponsavel({ params }: { params: Promise<{ origem: string; id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId || session.user.role !== "PARENT") redirect("/login")
  const { origem: origemDaUrl, id } = await params
  const origem = lerOrigem(origemDaUrl)

  const { item, agora } = await carregarPost({ id: session.user.id, schoolId: session.user.schoolId }, origem, id)

  if (!item) {
    return (
      <div className="mx-auto w-full max-w-[640px] space-y-3">
        <h1 className="sr-only">Post</h1>
        <LinkDeVolta />
        <EstadoVazio
          tom="neutro"
          icone={FileQuestion}
          titulo="Este post não está disponível"
          descricao="Ele pode ter sido removido pela escola ou não ser para os seus filhos."
          acao={{ rotulo: "Ir para o início", href: "/parents" }}
          nivelDoTitulo={2}
        />
      </div>
    )
  }

  return <PaginaDoPost item={item} agora={agora} />
}

async function carregarPost(usuario: { id: string; schoolId: string }, origem: OrigemDoPost | null, id: string) {
  let item: ItemDoFeed | null = null
  if (origem && id) {
    try {
      item = await FeedDoResponsavel.item(usuario, origem, id)
    } catch (erro) {
      if (!(erro instanceof ApiError) || erro.statusCode !== 404) throw erro
    }
  }
  return { item, agora: Date.now() }
}
