// Testes do envio único pelo WhatsApp (yarn test:unit). O banco é simulado em memória.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  chaveConfere,
  esquema,
  MAX_ITENS,
  mudancasDoResultado,
  registrarResultados,
  reservarEnvios,
  type Destinatario,
} from "./entregas"

const SEGREDO = "a".repeat(64)

test("a chave confere só com Bearer e o valor exato", () => {
  assert.equal(chaveConfere(`Bearer ${SEGREDO}`, SEGREDO), true)
  assert.equal(chaveConfere(`Bearer ${SEGREDO}x`, SEGREDO), false)
  assert.equal(chaveConfere(SEGREDO, SEGREDO), false, "sem o prefixo Bearer")
  assert.equal(chaveConfere(null, SEGREDO), false)
  assert.equal(chaveConfere("Bearer ", SEGREDO), false)
})

test("chave curta ou ausente no app recusa tudo", () => {
  assert.equal(chaveConfere("Bearer curta", "curta"), false)
  assert.equal(chaveConfere("Bearer ", ""), false)
  assert.equal(chaveConfere("Bearer x", undefined), false)
})

const item = (tipo: Destinatario["type"] = "WHATSAPP_ACTIVITY", usuario = "responsavel-1"): Destinatario => ({
  type: tipo,
  entityId: "envio-1",
  recipientUserId: usuario,
})

test("o pedido aceita só as ações e tipos conhecidos", () => {
  assert.equal(esquema.safeParse({ action: "claim", items: [item()] }).success, true)
  assert.equal(esquema.safeParse({ action: "apagar", items: [item()] }).success, false)
  assert.equal(esquema.safeParse({ action: "claim", items: [{ ...item(), type: "SMS" }] }).success, false)
  assert.equal(esquema.safeParse({ action: "claim", items: [] }).success, false)
  const demais = Array.from({ length: MAX_ITENS + 1 }, () => item())
  assert.equal(esquema.safeParse({ action: "claim", items: demais }).success, false)
  assert.equal(
    esquema.safeParse({ action: "report", items: [{ ...item(), outcome: "sent", providerMessageId: "wamid.1" }] })
      .success,
    true,
  )
})

// Banco em memória: linhas WHATSAPP das duas tabelas, com o filtro que o Prisma aplicaria.
interface Linha {
  tabela: "activity" | "announcement"
  entityId: string
  userId: string
  provider: "PLATFORM" | "WHATSAPP"
  status: string
  claimedAt: Date | null
  [campo: string]: unknown
}

function bancoFalso(linhas: Linha[]) {
  type Filtro = Record<string, unknown> & { claimedAt: null | { not: null } }
  const atende = (linha: Linha, tabela: Linha["tabela"], entityId: string, where: Filtro) =>
    linha.tabela === tabela &&
    linha.entityId === entityId &&
    linha.userId === where.userId &&
    linha.provider === where.provider &&
    linha.status === where.status &&
    (where.claimedAt === null ? linha.claimedAt === null : linha.claimedAt !== null)

  const tabela = (nome: Linha["tabela"], campoDoId: string) => ({
    updateMany: async ({ where, data }: { where: Filtro; data: Record<string, unknown> }) => {
      const alvo = linhas.filter((l) => atende(l, nome, where[campoDoId] as string, where))
      for (const linha of alvo) Object.assign(linha, data)
      return { count: alvo.length }
    },
  })
  return {
    activityRecipient: tabela("activity", "activityId"),
    announcementRecipient: tabela("announcement", "announcementId"),
  } as unknown as Parameters<typeof reservarEnvios>[0]
}

const linhaPendente = (tabela: Linha["tabela"], userId = "responsavel-1"): Linha => ({
  tabela,
  entityId: "envio-1",
  userId,
  provider: "WHATSAPP",
  status: "PENDING",
  claimedAt: null,
})

test("a mesma mensagem da fila duas vezes: só a primeira reserva o envio", async () => {
  const linhas = [linhaPendente("activity")]
  const db = bancoFalso(linhas)
  assert.deepEqual(await reservarEnvios(db, [item()]), [{ claimed: true }])
  assert.deepEqual(await reservarEnvios(db, [item()]), [{ claimed: false }])
  assert.ok(linhas[0].claimedAt instanceof Date)
})

test("comunicado e atividade com o mesmo id ficam em tabelas separadas", async () => {
  const linhas = [linhaPendente("activity"), linhaPendente("announcement")]
  const db = bancoFalso(linhas)
  const resultado = await reservarEnvios(db, [item("WHATSAPP_ACTIVITY"), item("WHATSAPP_ANNOUNCEMENT")])
  assert.deepEqual(resultado, [{ claimed: true }, { claimed: true }])
})

test("a linha da plataforma, outro responsável ou envio apagado não são reservados", async () => {
  const linhas = [{ ...linhaPendente("activity"), provider: "PLATFORM" as const }, linhaPendente("activity", "outro")]
  const db = bancoFalso(linhas)
  assert.deepEqual(await reservarEnvios(db, [item()]), [{ claimed: false }])
  assert.equal(linhas[1].claimedAt, null)
})

test("envio já terminado (enviado ou com falha) não é reservado de novo", async () => {
  const linhas = [{ ...linhaPendente("announcement"), status: "SENT" }]
  assert.deepEqual(await reservarEnvios(bancoFalso(linhas), [item("WHATSAPP_ANNOUNCEMENT")]), [{ claimed: false }])
})

test("enviado: marca SENT com o id da mensagem da Meta e limpa o erro", () => {
  const agora = new Date("2026-12-14T12:00:00Z")
  assert.deepEqual(mudancasDoResultado({ ...item(), outcome: "sent", providerMessageId: "wamid.1" }, agora), {
    status: "SENT",
    sentAt: agora,
    providerMessageId: "wamid.1",
    errorCode: null,
    errorMessage: null,
  })
})

test("cada resultado muda a linha do jeito certo", () => {
  const agora = new Date()
  assert.deepEqual(mudancasDoResultado({ ...item(), outcome: "failed", errorCode: "131026", errorMessage: "x" }, agora), {
    status: "FAILED",
    errorCode: "131026",
    errorMessage: "x",
  })
  assert.deepEqual(mudancasDoResultado({ ...item(), outcome: "retry", errorCode: "503" }, agora), {
    claimedAt: null,
    errorCode: "503",
    errorMessage: null,
  })
  assert.deepEqual(mudancasDoResultado({ ...item(), outcome: "unconfirmed" }, agora), {
    errorCode: "UNCONFIRMED",
    errorMessage: null,
  })
})

test("tentar de novo desfaz a reserva, e a próxima entrega da fila consegue reservar", async () => {
  const linhas = [linhaPendente("activity")]
  const db = bancoFalso(linhas)
  await reservarEnvios(db, [item()])
  assert.deepEqual(await registrarResultados(db, [{ ...item(), outcome: "retry", errorCode: "503" }]), [
    { updated: true },
  ])
  assert.equal(linhas[0].status, "PENDING")
  assert.deepEqual(await reservarEnvios(db, [item()]), [{ claimed: true }])
})

test("não confirmado continua reservado: a mensagem repetida não envia de novo", async () => {
  const linhas = [linhaPendente("activity")]
  const db = bancoFalso(linhas)
  await reservarEnvios(db, [item()])
  await registrarResultados(db, [{ ...item(), outcome: "unconfirmed", errorCode: "TIMEOUT" }])
  assert.equal(linhas[0].errorCode, "TIMEOUT")
  assert.deepEqual(await reservarEnvios(db, [item()]), [{ claimed: false }])
})

test("resultado de envio sem reserva, ou já registrado, não muda nada", async () => {
  const linhas = [linhaPendente("announcement")]
  const db = bancoFalso(linhas)
  const enviado = { ...item("WHATSAPP_ANNOUNCEMENT"), outcome: "sent" as const, providerMessageId: "wamid.1" }
  assert.deepEqual(await registrarResultados(db, [enviado]), [{ updated: false }], "sem reserva")
  await reservarEnvios(db, [item("WHATSAPP_ANNOUNCEMENT")])
  assert.deepEqual(await registrarResultados(db, [enviado]), [{ updated: true }])
  assert.equal(linhas[0].status, "SENT")
  assert.deepEqual(await registrarResultados(db, [{ ...enviado, outcome: "failed" }]), [{ updated: false }])
  assert.equal(linhas[0].status, "SENT")
})
