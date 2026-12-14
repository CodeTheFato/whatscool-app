import { readFile } from "node:fs/promises"

// O app que o Playwright sobe grava a saída neste arquivo (veja playwright.config.ts),
// para os testes conferirem o que vai para o log.
export const LOG_DO_SERVIDOR = "e2e/.logs/servidor.log"

// Devolve o log do app de teste, ou null quando a suíte usa um app externo (E2E_BASE_URL).
export async function lerLogDoServidor(): Promise<string | null> {
  if (process.env.E2E_BASE_URL) return null
  // A linha de log sai antes da resposta, mas passa por um pipe até o arquivo.
  await new Promise((resolve) => setTimeout(resolve, 500))
  return readFile(LOG_DO_SERVIDOR, "utf8")
}

// Só o que o app escreve: sem as linhas de acesso do `next dev` ("GET /convite/<token> 200 in 30ms").
// O caminho do link aparece nelas como apareceria no log de requisições da hospedagem; o que o
// item 3 do QA proíbe é o app escrever token, código ou contato no log.
export function semLinhasDeAcesso(log: string): string {
  return log
    .split("\n")
    .filter((linha) => !/^\s*(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) \//.test(linha))
    .join("\n")
}
