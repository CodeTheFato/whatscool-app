import { test as base, expect, type BrowserContext, type Page } from "@playwright/test"
import { arquivoDeSessao, type Persona } from "./personas"

type AbrirComo = (persona: Persona | "anonimo") => Promise<Page>

// `abrirComo` abre uma aba já logada na persona (ou sem login).
// Um teste pode abrir várias personas e seguir o fluxo entre elas.
// Qualquer erro de JavaScript na página ou resposta 5xx reprova o teste.
export const test = base.extend<{ abrirComo: AbrirComo }>({
  abrirComo: async ({ browser, baseURL, locale, timezoneId, viewport }, usar) => {
    const contextos: BrowserContext[] = []
    const problemas: string[] = []

    // `usar` é o `use` do Playwright (renomeado para o lint de hooks do React não confundir)
    await usar(async (persona) => {
      const contexto = await browser.newContext({
        baseURL,
        locale,
        timezoneId,
        viewport,
        storageState: persona === "anonimo" ? undefined : arquivoDeSessao(persona),
      })
      contextos.push(contexto)
      const page = await contexto.newPage()
      page.on("pageerror", (erro) => problemas.push(`[${persona}] erro de JavaScript em ${page.url()}: ${erro.message}`))
      page.on("response", (resposta) => {
        if (resposta.status() >= 500) {
          problemas.push(`[${persona}] HTTP ${resposta.status()} em ${resposta.request().method()} ${resposta.url()}`)
        }
      })
      return page
    })

    await Promise.all(contextos.map((contexto) => contexto.close()))
    expect(problemas, "nenhuma página pode ter erro de JavaScript nem resposta 5xx").toEqual([])
  },
})

export { expect }

// Sufixo único para os títulos criados pelo teste: a suíte roda várias vezes no mesmo banco.
export const marca = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`

// Abre a tela e espera os dados carregarem e o React assumir a página,
// para que o primeiro clique não se perca (o `next dev` compila cada tela na primeira visita).
// A espera tem limite: no build de produção o Next pré-carrega os links da tela,
// e um link para tela inexistente deixa a conexão aberta (item 5 do QA).
export async function visitar(page: Page, url: string) {
  const resposta = await page.goto(url)
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {})
  return resposta
}

export function esperarEnvio(page: Page, caminho: string | RegExp, metodo = "POST") {
  return page.waitForResponse((resposta) => {
    if (resposta.request().method() !== metodo) return false
    const { pathname } = new URL(resposta.url())
    return typeof caminho === "string" ? pathname === caminho : caminho.test(pathname)
  })
}
