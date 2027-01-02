// Testes da volta depois do login (yarn test:unit).
import { test } from "node:test"
import assert from "node:assert/strict"
import { destinoDepoisDoLogin } from "./destino"

test("volta para o post que a pessoa abriu antes de entrar", () => {
  assert.equal(destinoDepoisDoLogin("/parents", "/parents/post/comunicado/abc"), "/parents/post/comunicado/abc")
  assert.equal(destinoDepoisDoLogin("/parents", "/parents?tipo=LICAO"), "/parents?tipo=LICAO")
  assert.equal(destinoDepoisDoLogin("/parents", "/parents"), "/parents")
})

test("sem volta, ou volta para outra área, vai para o início da pessoa", () => {
  assert.equal(destinoDepoisDoLogin("/parents", null), "/parents")
  assert.equal(destinoDepoisDoLogin("/parents", ""), "/parents")
  assert.equal(destinoDepoisDoLogin("/teacher", "/parents/post/comunicado/abc"), "/teacher")
  assert.equal(destinoDepoisDoLogin("/parents", "/parentsx/algo"), "/parents")
})

test("não leva para fora do site", () => {
  for (const fora of ["https://golpe.example/parents", "//golpe.example/parents", "/\\golpe.example", "javascript:alert(1)"]) {
    assert.equal(destinoDepoisDoLogin("/parents", fora), "/parents", fora)
  }
})
