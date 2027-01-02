// Testes das regras da navegação (yarn test:unit).
import { test } from "node:test"
import assert from "node:assert/strict"
import { hrefAtivo, iniciais, numeroDoContador, telaDeDentro } from "./rotas"

const MENU_DO_RESPONSAVEL = ["/parents", "/parents/activities", "/parents/calendar", "/parents/messages", "/parents/children"]

test("o início só acende na própria tela", () => {
  assert.equal(hrefAtivo("/parents", MENU_DO_RESPONSAVEL, "/parents"), "/parents")
  assert.equal(hrefAtivo("/parents/calendar", MENU_DO_RESPONSAVEL, "/parents"), "/parents/calendar")
  // Turmas não está na barra inferior da professora: nada acende (o "Mais" fica marcado)
  const BARRA_DA_PROFESSORA = ["/teacher", "/teacher/activities", "/teacher/calendar", "/teacher/communication"]
  assert.equal(hrefAtivo("/teacher/classes", BARRA_DA_PROFESSORA, "/teacher"), null)
  assert.equal(hrefAtivo("/parents/conta", MENU_DO_RESPONSAVEL, "/parents"), null)
  assert.equal(hrefAtivo("/parents/post/comunicado/abc", MENU_DO_RESPONSAVEL, "/parents"), "/parents")
})

test("uma tela de dentro acende a seção dela", () => {
  assert.equal(hrefAtivo("/secretary/students/novo", ["/secretary", "/secretary/students"]), "/secretary/students")
  assert.equal(hrefAtivo("/teacher/classes/abc123", ["/teacher", "/teacher/classes"]), "/teacher/classes")
})

test("um endereço que só começa igual não acende o item", () => {
  assert.equal(hrefAtivo("/parents/activitiesx", ["/parents/activities"]), null)
  assert.equal(hrefAtivo("/parents/conta", ["/parents/activities", "/parents/messages"]), null)
})

test("a tela de dentro ganha um nome para o cabeçalho", () => {
  assert.equal(telaDeDentro("/secretary/students", "/secretary/students"), null)
  assert.equal(telaDeDentro("/secretary/students/novo", "/secretary/students"), "Novo cadastro")
  assert.equal(telaDeDentro("/secretary/teachers/import", "/secretary/teachers"), "Importação")
  assert.equal(telaDeDentro("/admin/schools/new", "/admin/schools"), "Novo cadastro")
  assert.equal(telaDeDentro("/admin/ia/abc123", "/admin/ia"), "Detalhes")
})

test("contador grande vira 99+", () => {
  assert.equal(numeroDoContador(7), "7")
  assert.equal(numeroDoContador(99), "99")
  assert.equal(numeroDoContador(150), "99+")
})

test("iniciais usam o primeiro e o último nome", () => {
  assert.equal(iniciais("Marcos Oliveira"), "MO")
  assert.equal(iniciais("Ana Maria Souza Lima"), "AL")
  assert.equal(iniciais("ana"), "A")
  assert.equal(iniciais("  "), "?")
})
