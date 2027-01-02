// Opções de interação escolhidas ao publicar um comunicado ou uma atividade (OpcoesDeInteracao
// em tipos.ts): aceitar reações, pedir confirmação de presença e o prazo dela.
import { z } from "zod"
import { lerPrazoDaPresenca } from "./regras"

export const opcoesDeInteracaoSchema = z.object({
  permiteReacoes: z.boolean({ error: "permiteReacoes deve ser verdadeiro ou falso" }).default(true),
  pedePresenca: z.boolean({ error: "pedePresenca deve ser verdadeiro ou falso" }).default(false),
  // ISO (data e hora) ou só a data. Vazio = vale a data do evento (atividade) ou sem prazo (comunicado).
  prazoDaPresenca: z.string({ error: "prazoDaPresenca deve ser uma data" }).nullable().optional(),
})

export interface OpcoesParaGravar {
  allowReactions: boolean
  requestsRsvp: boolean
  rsvpDeadline: Date | null
}

/** As colunas do banco a partir do corpo do pedido. O prazo só vale quando o post pede presença. */
export function opcoesParaGravar(corpo: unknown, agora = new Date()): OpcoesParaGravar | { erro: string } {
  const lido = opcoesDeInteracaoSchema.safeParse(corpo ?? {})
  if (!lido.success) return { erro: lido.error.issues[0]?.message ?? "Opções de interação inválidas" }
  const { permiteReacoes, pedePresenca, prazoDaPresenca } = lido.data
  if (!pedePresenca) return { allowReactions: permiteReacoes, requestsRsvp: false, rsvpDeadline: null }
  const prazo = lerPrazoDaPresenca(prazoDaPresenca, agora)
  if ("erro" in prazo) return prazo
  return { allowReactions: permiteReacoes, requestsRsvp: true, rsvpDeadline: prazo.prazo }
}
