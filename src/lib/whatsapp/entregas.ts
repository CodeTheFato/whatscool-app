// Envio único pelo WhatsApp. A lambda chama o app antes e depois de falar com a Meta:
//
//   1. "claim" (reservar): o destinatário passa de pendente para reservado numa operação só.
//      Se a fila entregar a mesma mensagem de novo (a lambda caiu, a visibilidade venceu), a
//      segunda reserva não acontece e a lambda não envia: o pai recebe uma mensagem, não duas.
//   2. "report" (registrar): enviado (com o id da mensagem na Meta), falhou, liberar para tentar
//      de novo, ou não confirmado (a Meta pode ter recebido: não se tenta de novo).
//
// Quando não dá para saber se a Meta recebeu, o envio fica reservado e não é repetido. É melhor
// um pai sem a mensagem, visível no banco, do que duas mensagens pagas no celular dele.
import { createHash, timingSafeEqual } from "node:crypto"
import { z } from "zod"
import type { PrismaClient } from "@prisma/client"

export const TIPOS = ["WHATSAPP_ANNOUNCEMENT", "WHATSAPP_ACTIVITY"] as const

// Um lote da fila tem até 10 mensagens (o padrão do gatilho). O limite deixa folga para lotes maiores.
export const MAX_ITENS = 100

const destinatario = z.object({
  type: z.enum(TIPOS),
  // O id do comunicado ou da atividade (na fila o campo se chama announcementId para os dois)
  entityId: z.string().min(1).max(100),
  recipientUserId: z.string().min(1).max(100),
})

const resultado = destinatario.extend({
  outcome: z.enum(["sent", "failed", "retry", "unconfirmed"]),
  providerMessageId: z.string().max(200).nullish(),
  errorCode: z.string().max(50).nullish(),
  errorMessage: z.string().max(500).nullish(),
})

export const esquema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("claim"), items: z.array(destinatario).min(1).max(MAX_ITENS) }),
  z.object({ action: z.literal("report"), items: z.array(resultado).min(1).max(MAX_ITENS) }),
])

export type Destinatario = z.infer<typeof destinatario>
export type Resultado = z.infer<typeof resultado>

// A chave tem 32 caracteres ou mais (openssl rand -hex 32 gera 64). Comparação em tempo
// constante, pelos hashes, para o tamanho da chave também não vazar.
export const TAMANHO_MINIMO_DA_CHAVE = 32

export function chaveConfere(cabecalho: string | null, segredo: string | undefined): boolean {
  if (!segredo || segredo.length < TAMANHO_MINIMO_DA_CHAVE) return false
  if (!cabecalho?.startsWith("Bearer ")) return false
  const recebida = createHash("sha256").update(cabecalho.slice("Bearer ".length)).digest()
  const esperada = createHash("sha256").update(segredo).digest()
  return timingSafeEqual(recebida, esperada)
}

type Db = Pick<PrismaClient, "activityRecipient" | "announcementRecipient">

// Campos que mudam numa linha WHATSAPP. Os dois modelos têm os mesmos nomes.
interface Mudancas {
  claimedAt?: Date | null
  status?: "SENT" | "FAILED"
  sentAt?: Date
  providerMessageId?: string | null
  errorCode?: string | null
  errorMessage?: string | null
}

interface Condicao {
  status: "PENDING"
  claimedAt: null | { not: null }
}

async function atualizar(db: Db, item: Destinatario, condicao: Condicao, data: Mudancas): Promise<boolean> {
  const linha = { userId: item.recipientUserId, provider: "WHATSAPP" as const, ...condicao }
  const { count } =
    item.type === "WHATSAPP_ACTIVITY"
      ? await db.activityRecipient.updateMany({ where: { activityId: item.entityId, ...linha }, data })
      : await db.announcementRecipient.updateMany({ where: { announcementId: item.entityId, ...linha }, data })
  return count > 0
}

/**
 * Reserva o envio de cada destinatário. `claimed: false` quer dizer "não envie": já foi reservado
 * (mensagem repetida pela fila), já terminou, ou a linha não existe mais (o envio foi apagado).
 */
export async function reservarEnvios(db: Db, itens: Destinatario[], agora = new Date()) {
  const resultados: { claimed: boolean }[] = []
  for (const item of itens) {
    const claimed = await atualizar(db, item, { status: "PENDING", claimedAt: null }, { claimedAt: agora })
    resultados.push({ claimed })
  }
  return resultados
}

/** O que cada resultado da lambda muda na linha. Só vale para um envio reservado e ainda pendente. */
export function mudancasDoResultado(item: Resultado, agora: Date): Mudancas {
  const erro = { errorCode: item.errorCode ?? null, errorMessage: item.errorMessage ?? null }
  switch (item.outcome) {
    case "sent":
      return {
        status: "SENT",
        sentAt: agora,
        providerMessageId: item.providerMessageId ?? null,
        errorCode: null,
        errorMessage: null,
      }
    case "failed":
      return { status: "FAILED", ...erro }
    case "retry":
      // A Meta não recebeu: a reserva é desfeita e a próxima entrega da fila tenta de novo
      return { claimedAt: null, ...erro }
    case "unconfirmed":
      // Pode ter chegado: continua reservado e pendente, com o motivo, e não é enviado de novo
      return { errorCode: item.errorCode ?? "UNCONFIRMED", errorMessage: item.errorMessage ?? null }
  }
}

export async function registrarResultados(db: Db, itens: Resultado[], agora = new Date()) {
  const resultados: { updated: boolean }[] = []
  for (const item of itens) {
    const updated = await atualizar(
      db,
      item,
      { status: "PENDING", claimedAt: { not: null } },
      mudancasDoResultado(item, agora),
    )
    resultados.push({ updated })
  }
  return resultados
}
