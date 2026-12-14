import { gravarNaCaixaDeSaida } from "@/lib/acesso/caixa-de-saida"
import { urlDoApp } from "@/lib/acesso/url"

// Envio direto pela Cloud API da Meta, sem a fila: convite, código de acesso e aviso de troca de
// celular são mensagens que a pessoa está esperando na tela. Os avisos da escola continuam pela
// fila e pela Lambda (lambda/whatsapp-notifier). Mesmas variáveis da Lambda para o token e o número.
export type ResultadoDoWhatsapp =
  | { enviado: true; id: string | null; via: "META" | "CAIXA_DE_SAIDA" }
  | { enviado: false; motivo: string; codigo?: number }

const TEMPO_LIMITE_MS = 10_000

export function whatsappLigado(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID)
}

// A Meta recusa parâmetro com quebra de linha, tabulação ou mais de 4 espaços seguidos
export function paraParametro(texto: string, maximo = 60): string {
  const limpo = texto.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim()
  return limpo.length > maximo ? `${limpo.slice(0, maximo - 1).trimEnd()}…` : limpo
}

interface Template {
  nome: string
  componentes: unknown[]
}

async function enviarTemplate(para: string, template: Template, registro: { tipo: string; link?: string; codigo?: string }): Promise<ResultadoDoWhatsapp> {
  const token = process.env.WHATSAPP_TOKEN
  const numero = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!token || !numero) {
    const gravou = await gravarNaCaixaDeSaida({ canal: "WHATSAPP", para, ...registro })
    if (gravou) return { enviado: true, id: null, via: "CAIXA_DE_SAIDA" }
    console.warn(`[whatsapp] Envio direto desligado (WHATSAPP_TOKEN ou WHATSAPP_PHONE_NUMBER_ID ausente). tipo=${registro.tipo}`)
    return { enviado: false, motivo: "O envio pelo WhatsApp não está configurado" }
  }

  const versao = process.env.WHATSAPP_GRAPH_VERSION ?? "v25.0"
  const controle = new AbortController()
  const relogio = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS)
  try {
    const resposta = await fetch(`https://graph.facebook.com/${versao}/${numero}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: para,
        type: "template",
        template: {
          name: template.nome,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "pt_BR" },
          components: template.componentes,
        },
      }),
      signal: controle.signal,
    })
    const corpo = (await resposta.json().catch(() => ({}))) as {
      messages?: { id?: string }[]
      error?: { code?: number; message?: string }
    }
    if (!resposta.ok) {
      const codigo = corpo.error?.code
      console.error(`[whatsapp] Meta recusou. tipo=${registro.tipo} status=${resposta.status} codigo=${codigo ?? "-"}`)
      return { enviado: false, motivo: motivoDoErro(codigo), codigo }
    }
    return { enviado: true, id: corpo.messages?.[0]?.id ?? null, via: "META" }
  } catch (erro) {
    const abortou = erro instanceof Error && erro.name === "AbortError"
    console.error(`[whatsapp] Falha ao chamar a Meta. tipo=${registro.tipo} ${abortou ? "tempo esgotado" : ""}`)
    return { enviado: false, motivo: "Não foi possível falar com o WhatsApp agora" }
  } finally {
    clearTimeout(relogio)
  }
}

// Erros mais comuns, em palavras da secretaria
function motivoDoErro(codigo: number | undefined): string {
  switch (codigo) {
    case 131026:
      return "O número não recebe mensagens do WhatsApp"
    case 132001:
    case 132000:
      return "O template da mensagem não está aprovado na Meta"
    case 131000:
      return "A Meta não aceitou a mensagem agora (template em análise?)"
    case 130429:
    case 131056:
      return "Limite de envio da Meta atingido; tente mais tarde"
    case 190:
      return "O token do WhatsApp venceu"
    default:
      return "O WhatsApp recusou a mensagem"
  }
}

// convite_whatscool: corpo com {{person_name}} e {{school_name}}; botão de URL que termina no token
export function enviarConviteWhatsapp(para: string, dados: { nome: string; escola: string; token: string }) {
  return enviarTemplate(
    para,
    {
      nome: process.env.WHATSAPP_TEMPLATE_INVITE || "convite_whatscool",
      componentes: [
        {
          type: "body",
          parameters: [
            { type: "text", parameter_name: "person_name", text: paraParametro(dados.nome.split(" ")[0], 30) },
            { type: "text", parameter_name: "school_name", text: paraParametro(dados.escola) },
          ],
        },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: dados.token }] },
      ],
    },
    { tipo: "convite", link: urlDoApp(`/convite/${dados.token}`) },
  )
}

// codigo_acesso: template de Autenticação (texto fixo da Meta) com o botão "Copiar código"
export function enviarCodigoWhatsapp(para: string, codigo: string) {
  return enviarTemplate(
    para,
    {
      nome: process.env.WHATSAPP_TEMPLATE_LOGIN_CODE || "codigo_acesso",
      componentes: [
        { type: "body", parameters: [{ type: "text", text: codigo }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: codigo }] },
      ],
    },
    { tipo: "codigo", codigo },
  )
}

// aviso_troca_numero: vai para o número antigo
export function enviarAvisoDeTrocaWhatsapp(para: string, escola: string) {
  return enviarTemplate(
    para,
    {
      nome: process.env.WHATSAPP_TEMPLATE_PHONE_CHANGED || "aviso_troca_numero",
      componentes: [{ type: "body", parameters: [{ type: "text", parameter_name: "school_name", text: paraParametro(escola) }] }],
    },
    { tipo: "aviso-troca-de-numero" },
  )
}
