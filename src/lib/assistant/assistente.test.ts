// Testes de unidade do assistente de IA (yarn test:unit): datas no fuso da escola, buscas sem
// acento, histórico que vai para a IA e instruções. Nada aqui chama a API nem o banco.
import { test } from "node:test"
import assert from "node:assert/strict"
import { ApiError } from "@/lib/api/errors"
import { LIMITES, MARCA_DE_CORTE, montarSistema, prepararHistorico } from "./conversa"
import { contem, dataCurta, fimDoDia, fusoValido, hojeISO, inicioDoDia, normalizar, trecho } from "./formato"

const SP = "America/Sao_Paulo"

test("o dia começa e termina no fuso da escola", () => {
  assert.equal(inicioDoDia("2026-12-12", SP).toISOString(), "2026-12-12T03:00:00.000Z")
  assert.equal(fimDoDia("2026-12-12", SP).toISOString(), "2026-12-13T02:59:59.999Z")
  assert.equal(inicioDoDia("2026-12-12", "America/Manaus").toISOString(), "2026-12-12T04:00:00.000Z")
})

test("hoje é o dia da escola, não o do servidor em UTC", () => {
  // 01h30 em UTC ainda é o dia anterior em São Paulo
  assert.equal(hojeISO(SP, new Date("2026-12-13T01:30:00Z")), "2026-12-12")
})

test("datas curtas trazem o dia da semana", () => {
  assert.equal(dataCurta("2026-12-18T15:00:00Z", SP), "sex., 18/12/2026")
  assert.equal(dataCurta(null, SP), null)
})

test("fuso inválido no cadastro cai para São Paulo", () => {
  assert.equal(fusoValido("Fuso/Inexistente"), SP)
  assert.equal(fusoValido(null), SP)
  assert.equal(fusoValido("America/Manaus"), "America/Manaus")
})

test("busca ignora acentos, maiúsculas e o º das séries", () => {
  assert.equal(normalizar("5º Ano Á"), "5o ano a")
  assert.ok(contem("1º ano A", "1o ano"))
  assert.ok(contem("João Pereira", "joao"))
  assert.ok(contem("qualquer coisa", undefined))
  assert.ok(!contem(null, "x"))
})

test("trecho corta textos longos e junta espaços", () => {
  assert.equal(trecho("  um   texto\ncurto ", 50), "um texto curto")
  assert.equal(trecho("abcdefghij", 5), "abcd…")
})

test("histórico começa por uma pergunta e junta falas seguidas do mesmo lado", () => {
  const historico = prepararHistorico([
    { papel: "assistente", texto: "sobrou do início" },
    { papel: "usuario", texto: "primeira" },
    { papel: "usuario", texto: "complemento" },
    { papel: "assistente", texto: "resposta" },
    { papel: "usuario", texto: "segunda" },
  ])
  assert.deepEqual(historico, [
    { role: "user", content: "primeira\n\ncomplemento" },
    { role: "assistant", content: "resposta" },
    { role: "user", content: "segunda" },
  ])
})

test("histórico manda só as últimas mensagens, com tamanho limitado", () => {
  const muitas = Array.from({ length: 30 }, (_, i) => ({
    papel: (i % 2 === 0 ? "usuario" : "assistente") as "usuario" | "assistente",
    texto: `mensagem ${i} ${"x".repeat(2000)}`,
  }))
  muitas.push({ papel: "usuario", texto: "última" })
  const historico = prepararHistorico(muitas)
  assert.ok(historico.length <= LIMITES.mensagensNoHistorico)
  assert.equal(historico[0].role, "user")
  for (const m of historico) {
    const limite = m.role === "user" ? LIMITES.caracteresPorMensagem : LIMITES.caracteresPorResposta + MARCA_DE_CORTE.length + 2
    assert.ok(String(m.content).length <= limite)
  }
  assert.equal(historico.at(-1)?.content, "última")
})

test("respostas anteriores vão inteiras; só as enormes são encurtadas, com aviso", () => {
  const media = "r".repeat(3000)
  const enorme = "e".repeat(LIMITES.caracteresPorResposta + 500)
  const historico = prepararHistorico([
    { papel: "usuario", texto: "primeira" },
    { papel: "assistente", texto: media },
    { papel: "usuario", texto: "segunda" },
    { papel: "assistente", texto: enorme },
    { papel: "usuario", texto: "terceira" },
  ])
  assert.equal(historico[1].content, media)
  const cortada = String(historico[3].content)
  assert.ok(cortada.endsWith(MARCA_DE_CORTE))
  assert.ok(cortada.length < enorme.length)
})

test("sem pergunta no fim, o pedido é recusado", () => {
  assert.throws(
    () => prepararHistorico([{ papel: "usuario", texto: "a" }, { papel: "assistente", texto: "b" }]),
    (e) => e instanceof ApiError && e.statusCode === 400,
  )
  assert.throws(() => prepararHistorico([]), ApiError)
})

test("as instruções trazem a escola, a pessoa e a data de hoje", () => {
  const sistema = montarSistema({
    nome: "Carla",
    papel: "TEACHER",
    escola: "Escola Ipê",
    fuso: SP,
    agora: new Date("2026-12-12T15:00:00Z"),
  })
  assert.match(sistema, /Escola Ipê/)
  assert.match(sistema, /Carla, professor\(a\)/)
  assert.match(sistema, /2026-12-12/)
  assert.match(sistema, /só consulta/)
})
