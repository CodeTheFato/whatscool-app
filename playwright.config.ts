import { defineConfig, devices } from "@playwright/test"
import { LOG_DO_SERVIDOR } from "./e2e/support/servidor"
import { CAIXA_DE_SAIDA } from "./e2e/support/caixa-de-saida"

// A suíte cria comunicados, alunos e contas: só pode rodar contra um banco local.
// - Sem E2E_BASE_URL, o Playwright sobe o app sozinho com E2E_DATABASE_URL.
// - Com E2E_BASE_URL, usa um app já rodando (que precisa estar num banco local).
const PORTA = Number(process.env.E2E_PORT ?? 3100)
const appExterno = process.env.E2E_BASE_URL
const baseURL = appExterno ?? `http://localhost:${PORTA}`
const bancoDeTeste = process.env.E2E_DATABASE_URL

if (!appExterno) {
  if (!bancoDeTeste) {
    throw new Error("Defina E2E_DATABASE_URL com um banco local já migrado e com os seeds (veja e2e/README.md).")
  }
  const host = new URL(bancoDeTeste).hostname
  if (!["localhost", "127.0.0.1"].includes(host)) {
    throw new Error(`E2E_DATABASE_URL aponta para "${host}". A suíte só roda em banco local.`)
  }
}

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  // As personas e o banco são compartilhados, e o `next dev` compila cada tela na primeira visita.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Para assistir com --headed: E2E_SLOWMO=400 espera 400 ms entre cada ação.
    launchOptions: { slowMo: Number(process.env.E2E_SLOWMO ?? 0) },
  },
  projects: [
    { name: "login", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      dependencies: ["login"],
    },
  ],
  webServer: appExterno
    ? undefined
    : {
        // A saída do app vai para LOG_DO_SERVIDOR, que os testes leem (item 3 do QA: nada de token ou e-mail no log).
        command: `mkdir -p e2e/.logs && yarn next ${process.env.CI ? "start" : "dev"} -p ${PORTA} 2>&1 | tee ${LOG_DO_SERVIDOR}`,
        url: `${baseURL}/login`,
        timeout: 240_000,
        reuseExistingServer: false,
        stdout: "ignore",
        env: {
          DATABASE_URL: bancoDeTeste!,
          NEXTAUTH_URL: baseURL,
          // Vazios de propósito: nenhum teste pode enfileirar WhatsApp nem chamar a IA de verdade.
          SQS_WHATSAPP_QUEUE_URL: "",
          AWS_ACCESS_KEY_ID: "",
          AWS_SECRET_ACCESS_KEY: "",
          ANTHROPIC_API_KEY: "",
          // Sem Resend e sem Meta: convites e códigos vão para arquivos que os testes leem
          RESEND_API_KEY: "",
          WHATSAPP_TOKEN: "",
          AUTH_OUTBOX_DIR: CAIXA_DE_SAIDA,
        },
      },
})
