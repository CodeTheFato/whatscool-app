import { test, expect, visitar } from "./support/test"

// Item 26 do QA: "Sair" só mudava de página e a sessão continuava aberta no navegador.
test("Sair encerra a sessão", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents")
  await pai.locator("header").getByRole("button", { name: /Marcos Oliveira/ }).click()
  await pai.getByRole("menuitem", { name: "Sair" }).click()
  await expect(pai).toHaveURL(/\/login/)

  await pai.goto("/parents")
  await expect(pai).toHaveURL(/\/login/)
})

// Item 9 do QA: o sino mostrava "3" fixo para todo mundo.
test("o sino mostra os não lidos de verdade e leva à caixa de entrada", async ({ abrirComo }) => {
  const pai = await abrirComo("pai")
  await visitar(pai, "/parents")
  const contagem = await (await pai.request.get("/api/chat/conversations/badges")).json()
  const total = contagem.chatUnreadCount + contagem.announcementUnreadCount + contagem.activityUnreadCount
  const sino = pai.getByRole("link", { name: /^Notificações/ })
  await expect(sino).toHaveAttribute("href", "/parents/messages")
  await expect(sino).toHaveAccessibleName(total > 0 ? `Notificações: ${total} não lidas` : "Notificações: nada novo")

  const professora = await abrirComo("professora")
  await visitar(professora, "/teacher")
  await expect(professora.getByRole("link", { name: /^Notificações/ })).toHaveAttribute("href", "/teacher/communication")

  // O admin da plataforma não tem caixa de entrada de escola
  const admin = await abrirComo("admin")
  await visitar(admin, "/admin")
  await expect(admin.getByRole("link", { name: /^Notificações/ })).toHaveCount(0)
})
