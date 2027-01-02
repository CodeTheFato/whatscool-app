// Chamadas do navegador à API do feed (src/lib/feed/tipos.ts lista as rotas).
// Erro da API vira ErroDoFeed com a mensagem em português que o servidor mandou.
import type {
  OrigemDoPost,
  PaginaDoFeed,
  PrecisaDeVoce,
  PresencaDoPost,
  Reacao,
  ReacoesDoPost,
  RespostaDePresenca,
} from "@/lib/feed/tipos"

export class ErroDoFeed extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
    this.name = "ErroDoFeed"
  }
}

async function pedir<T>(url: string, mensagemPadrao: string, init?: RequestInit): Promise<T> {
  let resposta: Response
  try {
    resposta = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
    })
  } catch {
    throw new ErroDoFeed(0, "Sem conexão. Confira a internet e tente de novo.")
  }
  const corpo = await resposta.json().catch(() => null)
  if (!resposta.ok) {
    const mensagem = typeof corpo?.error === "string" && resposta.status < 500 ? corpo.error : mensagemPadrao
    throw new ErroDoFeed(resposta.status, mensagem)
  }
  return corpo as T
}

const doPost = (origem: OrigemDoPost, id: string) => `/api/feed/${origem}/${encodeURIComponent(id)}`

export function buscarPagina(consulta: { cursor?: string | null; limite?: number }): Promise<PaginaDoFeed> {
  const busca = new URLSearchParams({ limite: String(consulta.limite ?? 20) })
  if (consulta.cursor) busca.set("cursor", consulta.cursor)
  return pedir(`/api/feed?${busca}`, "Não foi possível carregar o feed")
}

export function buscarPrecisaDeVoce(): Promise<PrecisaDeVoce> {
  return pedir("/api/feed/precisa-de-voce", "Não foi possível carregar as pendências")
}

export function marcarLido(origem: OrigemDoPost, id: string): Promise<{ lido: true }> {
  return pedir(`${doPost(origem, id)}/lido`, "Não foi possível marcar como lido", { method: "POST" })
}

export function darCiente(id: string): Promise<{ cienteEm: string }> {
  return pedir(`${doPost("comunicado", id)}/ciente`, "Não foi possível confirmar. Tente de novo.", { method: "POST" })
}

export function reagir(origem: OrigemDoPost, id: string, reacao: Reacao | null): Promise<ReacoesDoPost> {
  const url = `${doPost(origem, id)}/reacao`
  return reacao
    ? pedir(url, "Não foi possível reagir. Tente de novo.", { method: "PUT", body: JSON.stringify({ reacao }) })
    : pedir(url, "Não foi possível tirar a reação. Tente de novo.", { method: "DELETE" })
}

export function responderPresenca(
  origem: OrigemDoPost,
  id: string,
  resposta: { studentId: string; resposta: RespostaDePresenca; pessoas: number },
): Promise<PresencaDoPost> {
  return pedir(`${doPost(origem, id)}/presenca`, "Não foi possível salvar a presença. Tente de novo.", {
    method: "PUT",
    body: JSON.stringify(resposta),
    // Sai mesmo se a pessoa fechar a tela logo depois de mudar o número de pessoas
    keepalive: true,
  })
}

/** Resposta a um comunicado: abre (ou continua) uma conversa privada com a escola */
export function responderComunicado(id: string, mensagem: string): Promise<{ conversationId: string }> {
  return pedir(`/api/announcements/${encodeURIComponent(id)}/reply`, "Não foi possível enviar a resposta. Tente de novo.", {
    method: "POST",
    body: JSON.stringify({ message: mensagem }),
  })
}
