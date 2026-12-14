// Testes das regras de acesso (yarn test:unit): tokens, códigos, contatos mascarados,
// canais e situação do convite, e um WhatsApp por número.
import { test } from "node:test"
import assert from "node:assert/strict"

process.env.NEXTAUTH_SECRET ??= "segredo-de-teste"

const { gerarToken, hashDoToken, gerarCodigo, hashDoCodigo, codigoConfere } = await import("./tokens")
const { normalizarCelular, normalizarEmail, lerDestino, mascararCelular, mascararEmail } = await import("./destino")
const { recipientsWithPhone } = await import("../aws/sqs")
const { canaisDoConvite } = await import("../services/convite.service")
const { statusDoConvite } = await import("../services/implantacao.service")

test("o token vai para o banco só como hash, e o hash confere", () => {
  const { token, hash } = gerarToken()
  assert.match(token, /^[\w-]{40,}$/)
  assert.notEqual(token, hash)
  assert.equal(hashDoToken(token), hash)
  assert.notEqual(gerarToken().token, token)
})

test("o código tem 6 dígitos e só confere para o mesmo destino", () => {
  for (let i = 0; i < 50; i++) assert.match(gerarCodigo(), /^\d{6}$/)
  const hash = hashDoCodigo("5511987654321", "123456")
  assert.ok(codigoConfere("5511987654321", "123456", hash))
  assert.ok(!codigoConfere("5511987654321", "654321", hash))
  assert.ok(!codigoConfere("5511912345678", "123456", hash), "o mesmo código para outro número não vale")
  assert.ok(!codigoConfere("5511987654321", "", hash))
})

test("celular é normalizado com 55 e DDD; o resto é recusado", () => {
  assert.equal(normalizarCelular("(11) 98765-4321"), "5511987654321")
  assert.equal(normalizarCelular("+55 11 98765-4321"), "5511987654321")
  assert.equal(normalizarCelular("5511987654321"), "5511987654321")
  assert.equal(normalizarCelular("(11) 3456-7890"), "551134567890")
  assert.equal(normalizarCelular("98765-4321"), null)
  assert.equal(normalizarCelular("abc"), null)
})

test("a entrada vira celular ou e-mail", () => {
  assert.deepEqual(lerDestino("(11) 98765-4321"), { canal: "WHATSAPP", valor: "5511987654321" })
  assert.deepEqual(lerDestino("  Maria@Exemplo.com "), { canal: "EMAIL", valor: "maria@exemplo.com" })
  assert.equal(lerDestino("123"), null)
  assert.equal(normalizarEmail(" A@B.COM "), "a@b.com")
})

test("o contato aparece mascarado", () => {
  assert.equal(mascararCelular("5511987654321"), "(11) •••••-4321")
  const email = mascararEmail("maria.silva@exemplo.com")
  assert.ok(email.startsWith("m") && email.endsWith("@exemplo.com") && !email.includes("maria.silva"))
})

test("responsável recebe o convite pelo WhatsApp; sem celular, por e-mail; equipe por e-mail e WhatsApp", () => {
  const base = { email: null, phone: null, emailBouncedAt: null }
  assert.deepEqual(canaisDoConvite({ ...base, role: "PARENT", phone: "5511987654321", email: "a@b.com" }), ["WHATSAPP"])
  assert.deepEqual(canaisDoConvite({ ...base, role: "PARENT", email: "a@b.com" }), ["EMAIL"])
  assert.deepEqual(canaisDoConvite({ ...base, role: "PARENT" }), [])
  assert.deepEqual(canaisDoConvite({ ...base, role: "TEACHER", email: "p@b.com", phone: "5511987654321" }), ["EMAIL", "WHATSAPP"])
  assert.deepEqual(
    canaisDoConvite({ ...base, role: "TEACHER", email: "p@b.com", emailBouncedAt: new Date() }),
    [],
    "e-mail que volta não conta",
  )
})

test("a situação do convite no painel", () => {
  const agora = new Date("2026-12-15T12:00:00Z")
  const pessoa = { isActive: false, role: "PARENT" as const, email: null, phone: "5511987654321", emailBouncedAt: null }
  const convite = { sentAt: new Date("2026-12-14T12:00:00Z"), sendError: null, expiresAt: new Date("2026-12-21T12:00:00Z"), usedAt: null }

  assert.equal(statusDoConvite({ ...pessoa, isActive: true }, null, agora), "ENTROU")
  assert.equal(statusDoConvite({ ...pessoa, phone: null }, null, agora), "SEM_CONTATO")
  assert.equal(statusDoConvite(pessoa, null, agora), "NAO_CONVIDADO")
  assert.equal(statusDoConvite(pessoa, { ...convite, sentAt: null, sendError: "Número sem WhatsApp" }, agora), "FALHOU")
  assert.equal(statusDoConvite(pessoa, { ...convite, expiresAt: new Date("2026-12-15T11:00:00Z") }, agora), "VENCIDO")
  assert.equal(statusDoConvite(pessoa, convite, agora), "CONVIDADO")
})

test("cada número recebe um WhatsApp só, mesmo com pai e mãe no mesmo celular", () => {
  const celulares = new Map<string, string | null>([
    ["pai", "5511900000001"],
    ["mae", "5511900000001"],
    ["avo", "5511900000002"],
    ["sem", null],
  ])
  assert.deepEqual(recipientsWithPhone(["pai", "mae", "avo", "sem"], celulares), ["pai", "avo"])

  // Evento de várias turmas: o conjunto acumula entre as turmas
  const avisados = new Set<string>()
  assert.deepEqual(recipientsWithPhone(["pai", "sem"], celulares, avisados), ["pai"])
  assert.deepEqual(recipientsWithPhone(["mae", "avo"], celulares, avisados), ["avo"])
})
