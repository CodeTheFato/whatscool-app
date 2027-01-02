// Peças comuns das rotas de /api/feed.
import { ApiError } from "@/lib/api/errors"
import { lerOrigem } from "./regras"
import type { OrigemDoPost } from "./tipos"

export const EQUIPE = ["ADMIN", "SECRETARY", "TEACHER"]
export const RESPONSAVEL = ["PARENT"]

export interface ParametrosDoPost {
  params: Promise<{ origem: string; id: string }>
}

/** /api/feed/<origem>/<id>: origem "comunicado" ou "atividade"; qualquer outra coisa é 404. */
export async function lerPost({ params }: ParametrosDoPost): Promise<{ origem: OrigemDoPost; id: string }> {
  const { origem, id } = await params
  const lida = lerOrigem(origem)
  if (!lida || !id) throw new ApiError(404, "Post não encontrado")
  return { origem: lida, id }
}

/** Corpo JSON do pedido (400 se não for JSON). */
export async function lerCorpo(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    throw new ApiError(400, "Corpo inválido")
  }
}
