import type { Page } from "@playwright/test"
import { expect, esperarEnvio } from "./test"

type Destino = { escola: true } | { turma: string } | { aluno: string }

interface NovaComunicacao {
  conversa?: boolean
  destino: Destino
  titulo: string
  mensagem: string
  exigirConfirmacao?: boolean
}

// Abre o modal "Nova comunicação" a partir da página de comunicação e publica.
export async function novaComunicacao(page: Page, opcoes: NovaComunicacao) {
  await page.getByRole("button", { name: "Novo Comunicado" }).click()
  const modal = page.getByRole("dialog")

  if (opcoes.conversa) await modal.getByRole("button", { name: "Conversa direta" }).click()

  if ("escola" in opcoes.destino) {
    await modal.getByRole("button", { name: "Escola Inteira" }).click()
  } else if ("turma" in opcoes.destino) {
    await modal.getByRole("button", { name: "Turma Inteira" }).click()
    await modal.getByRole("combobox").filter({ hasText: "Escolha uma turma" }).click()
    await page.getByRole("option", { name: opcoes.destino.turma, exact: true }).click()
  } else {
    await modal.getByRole("button", { name: "Aluno Específico" }).click()
    await modal.getByRole("combobox").filter({ hasText: "Escolha um aluno" }).click()
    await page.getByRole("option", { name: opcoes.destino.aluno }).click()
  }

  await modal.getByPlaceholder(/Reunião de pais — 25\/03|Dúvida sobre atividade/).fill(opcoes.titulo)
  await modal.getByPlaceholder("Digite sua mensagem...").fill(opcoes.mensagem)

  if (opcoes.exigirConfirmacao) {
    const exigir = modal.getByRole("switch", { name: "Exigir confirmação" })
    await exigir.click()
    await expect(exigir).toBeChecked()
  }

  const [resposta] = await Promise.all([
    esperarEnvio(page, opcoes.conversa ? "/api/chat/conversations" : "/api/announcements"),
    modal.getByRole("button", { name: opcoes.conversa ? "Iniciar conversa" : "Publicar comunicado" }).click(),
  ])
  expect(resposta.status(), await resposta.text()).toBe(201)
}
