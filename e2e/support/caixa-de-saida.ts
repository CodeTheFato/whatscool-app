import { readdir, readFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { expect } from "@playwright/test"

// Sem Resend e sem Meta, o app grava convites e códigos nesta pasta (AUTH_OUTBOX_DIR, veja
// src/lib/acesso/caixa-de-saida.ts). Os testes leem daqui o link ou o código, como a pessoa leria no celular.
export const CAIXA_DE_SAIDA = resolve("e2e/.caixa-de-saida")

export interface Mensagem {
  canal: "EMAIL" | "WHATSAPP"
  para: string
  tipo: "convite" | "codigo" | "nova-senha" | "aviso-troca-de-numero" | "aviso-troca-de-email"
  link?: string
  codigo?: string
  em: string
}

async function mensagens(): Promise<Mensagem[]> {
  const arquivos = await readdir(CAIXA_DE_SAIDA).catch(() => [] as string[])
  const lidas = await Promise.all(
    arquivos.filter((a) => a.endsWith(".json")).sort().map(async (a) => JSON.parse(await readFile(join(CAIXA_DE_SAIDA, a), "utf8")) as Mensagem),
  )
  return lidas
}

// A última mensagem de `tipo` para `para` (e-mail ou celular só com dígitos, com ou sem o 55).
// Com `depoisDe` (o `em` de uma mensagem anterior), espera uma mensagem mais nova.
export async function esperarMensagem(para: string, tipo: Mensagem["tipo"], depoisDe?: string): Promise<Mensagem> {
  const alvo = para.includes("@") ? para.toLowerCase() : para.replace(/\D/g, "").replace(/^(?!55)/, "55")
  let achada: Mensagem | undefined
  await expect
    .poll(
      async () => {
        achada = (await mensagens()).filter((m) => m.para === alvo && m.tipo === tipo && (!depoisDe || m.em > depoisDe)).at(-1)
        return Boolean(achada)
      },
      { message: `mensagem "${tipo}" para o destino do teste`, timeout: 15_000 },
    )
    .toBe(true)
  return achada!
}

// Quantas mensagens de `tipo` foram para `para` até agora
export async function contarMensagens(para: string, tipo: Mensagem["tipo"]): Promise<number> {
  const alvo = para.includes("@") ? para.toLowerCase() : para.replace(/\D/g, "").replace(/^(?!55)/, "55")
  return (await mensagens()).filter((m) => m.para === alvo && m.tipo === tipo).length
}
