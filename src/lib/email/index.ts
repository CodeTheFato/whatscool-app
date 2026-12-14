import type { ReactElement } from "react"
import { Resend } from "resend"
import { gravarNaCaixaDeSaida, type RegistroDeSaida } from "@/lib/acesso/caixa-de-saida"

// Envio de e-mail (docs/domain/acesso.md). O Resend fica atrás desta função:
// trocar pelo Amazon SES muda só este arquivo.
export type ResultadoDoEmail =
  | { enviado: true; id: string | null; via: "RESEND" | "CAIXA_DE_SAIDA" }
  | { enviado: false; motivo: string }

export interface Email {
  para: string
  assunto: string
  react: ReactElement
  // Resposta vai para a escola, e não para o endereço de envio
  responderPara?: string | null
  // Evita o mesmo e-mail duas vezes se a requisição for repetida (ex.: o id do convite)
  chaveDeIdempotencia?: string
  // O que a caixa de saída de desenvolvimento grava (o link ou o código)
  registro: Omit<RegistroDeSaida, "canal" | "para" | "assunto">
}

let cliente: Resend | null = null
function resend(chave: string) {
  cliente ??= new Resend(chave)
  return cliente
}

export function emailLigado(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)
}

export async function enviarEmail(email: Email): Promise<ResultadoDoEmail> {
  const chave = process.env.RESEND_API_KEY
  const remetente = process.env.EMAIL_FROM
  if (!chave || !remetente) {
    const gravou = await gravarNaCaixaDeSaida({ canal: "EMAIL", para: email.para, assunto: email.assunto, ...email.registro })
    if (gravou) return { enviado: true, id: null, via: "CAIXA_DE_SAIDA" }
    console.warn(`[email] Envio desligado (RESEND_API_KEY ou EMAIL_FROM ausente). tipo=${email.registro.tipo}`)
    return { enviado: false, motivo: "O envio de e-mail não está configurado" }
  }

  try {
    const { data, error } = await resend(chave).emails.send(
      {
        from: remetente,
        to: email.para,
        subject: email.assunto,
        react: email.react,
        replyTo: email.responderPara ?? undefined,
        tags: [{ name: "tipo", value: email.registro.tipo }],
      },
      email.chaveDeIdempotencia ? { idempotencyKey: email.chaveDeIdempotencia } : undefined,
    )
    if (error) {
      console.error(`[email] Resend recusou. tipo=${email.registro.tipo} erro=${error.name}: ${error.message}`)
      return { enviado: false, motivo: error.name === "daily_quota_exceeded" || error.name === "monthly_quota_exceeded" ? "Limite de e-mails do plano atingido" : "O serviço de e-mail recusou o envio" }
    }
    return { enviado: true, id: data?.id ?? null, via: "RESEND" }
  } catch (erro) {
    console.error(`[email] Falha ao chamar o Resend. tipo=${email.registro.tipo}`, erro instanceof Error ? erro.message : erro)
    return { enviado: false, motivo: "Não foi possível falar com o serviço de e-mail" }
  }
}
