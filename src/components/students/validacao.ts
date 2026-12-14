// Validação do formulário de aluno no navegador (item 19 do QA: salvar com campos vazios só mostrava
// um aviso, sem dizer quais campos faltavam). O servidor confere e-mail e matrícula repetidos.
import type { StudentFormState } from "./types"

export type ErrosDoAluno = Partial<Record<keyof StudentFormState, string>>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Ordem em que os campos aparecem na tela: o foco vai para o primeiro com erro
const ORDEM: (keyof StudentFormState)[] = [
  "studentName",
  "studentEmail",
  "dateOfBirth",
  "registrationId",
  "parent1Name",
  "parent1Email",
  "parent1Phone",
  "parent1Kinship",
  "parent2Name",
  "parent2Email",
  "parent2Phone",
  "parent2Kinship",
]

function validarResponsavel(form: StudentFormState, prefixo: "parent1" | "parent2", erros: ErrosDoAluno) {
  const nome = form[`${prefixo}Name`].trim()
  const email = form[`${prefixo}Email`].trim()
  const digitos = form[`${prefixo}Phone`].replace(/\D/g, "")

  if (nome.length < 3) erros[`${prefixo}Name`] = "Informe o nome completo do responsável."
  // E-mail é opcional: o responsável entra pelo celular
  if (email && !EMAIL.test(email)) erros[`${prefixo}Email`] = "E-mail inválido."
  if (!digitos) erros[`${prefixo}Phone`] = "Informe o celular (WhatsApp) do responsável."
  else if (digitos.length < 10) erros[`${prefixo}Phone`] = "Telefone incompleto: informe o DDD e o número."
  if (!form[`${prefixo}Kinship`]) erros[`${prefixo}Kinship`] = "Selecione o parentesco."
}

export function validarAluno(form: StudentFormState, comSegundoResponsavel: boolean): ErrosDoAluno {
  const erros: ErrosDoAluno = {}

  if (form.studentName.trim().length < 3) erros.studentName = "Informe o nome completo do aluno."
  if (form.studentEmail.trim() && !EMAIL.test(form.studentEmail.trim())) erros.studentEmail = "E-mail inválido."
  // O responsável confirma esta data ao entrar num aparelho novo
  if (!form.dateOfBirth) erros.dateOfBirth = "Informe a data de nascimento do aluno."

  validarResponsavel(form, "parent1", erros)

  // O segundo responsável é opcional: só é validado se algum campo dele foi preenchido
  const segundoPreenchido = (["parent2Name", "parent2Email", "parent2Phone", "parent2Kinship", "parent2Cpf"] as const).some(
    (campo) => form[campo].trim(),
  )
  if (comSegundoResponsavel && segundoPreenchido) validarResponsavel(form, "parent2", erros)

  return erros
}

/** Leva o foco ao primeiro campo com erro, na ordem da tela. */
export function focarPrimeiroErro(erros: ErrosDoAluno) {
  const campo = ORDEM.find((c) => erros[c])
  if (!campo) return
  const el = document.getElementById(campo)
  el?.scrollIntoView({ behavior: "smooth", block: "center" })
  el?.focus({ preventScroll: true })
}

// Erros de conflito que o servidor devolve, levados ao campo certo
const ERROS_DO_SERVIDOR: [RegExp, keyof StudentFormState][] = [
  [/email do aluno/i, "studentEmail"],
  [/email do responsável 1/i, "parent1Email"],
  [/email do responsável 2/i, "parent2Email"],
  [/matrícula/i, "registrationId"],
]

export function erroDoServidorNoCampo(mensagem: string): ErrosDoAluno | null {
  const achado = ERROS_DO_SERVIDOR.find(([padrao]) => padrao.test(mensagem))
  return achado ? { [achado[1]]: mensagem } : null
}
