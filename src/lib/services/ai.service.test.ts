// Testes de unidade do tratamento de erros do gerador de lição (yarn test:unit).
// Os erros da Anthropic são montados pelo próprio SDK, sem chamar a API.
import { test } from "node:test"
import assert from "node:assert/strict"
import Anthropic from "@anthropic-ai/sdk"
import { ApiError } from "@/lib/api/errors"
import { SEM_CREDITO, semCreditoNaAnthropic, traduzirErro } from "./ai.service"

function erroDaApi(status: number, type: string, message: string) {
  return Anthropic.APIError.generate(status, { type: "error", error: { type, message } }, undefined, new Headers())
}

function capturar(erro: unknown): ApiError {
  const errosNoLog: unknown[] = []
  const original = console.error
  console.error = (...args: unknown[]) => void errosNoLog.push(args)
  try {
    traduzirErro(erro)
  } catch (e) {
    assert.ok(e instanceof ApiError, "deveria virar um ApiError")
    return e
  } finally {
    console.error = original
  }
  assert.fail("traduzirErro deveria lançar")
}

const SEM_SALDO = "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits."
const LIMITE = "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC."

test("crédito zerado vira mensagem de indisponível, sem pedir para tentar de novo", () => {
  const erro = capturar(erroDaApi(400, "invalid_request_error", SEM_SALDO))
  assert.equal(erro.statusCode, 503)
  assert.equal(erro.message, SEM_CREDITO)
  assert.doesNotMatch(erro.message, /tente de novo/i)
})

test("limite de gasto atingido também vira indisponível", () => {
  assert.equal(capturar(erroDaApi(400, "invalid_request_error", LIMITE)).message, SEM_CREDITO)
})

test("erro do tipo billing_error também vira indisponível", () => {
  assert.equal(capturar(erroDaApi(402, "billing_error", "Billing issue")).message, SEM_CREDITO)
})

test("outro erro 400 continua como falha passageira", () => {
  const erro = capturar(erroDaApi(400, "invalid_request_error", "messages: field required"))
  assert.equal(erro.statusCode, 502)
  assert.match(erro.message, /tente de novo/i)
})

test("excesso de pedidos pede para tentar de novo", () => {
  const erro = capturar(erroDaApi(429, "rate_limit_error", "Rate limited"))
  assert.equal(erro.statusCode, 429)
  assert.match(erro.message, /tente de novo/i)
})

test("chave recusada pede para avisar o suporte", () => {
  const erro = capturar(erroDaApi(401, "authentication_error", "invalid x-api-key"))
  assert.equal(erro.statusCode, 503)
  assert.match(erro.message, /chave/i)
})

test("semCreditoNaAnthropic ignora o que não é erro da API", () => {
  assert.equal(semCreditoNaAnthropic(new Error("credit balance")), false)
  assert.equal(semCreditoNaAnthropic(null), false)
})
