import { NOME_DO_PRODUTO } from "@/lib/marca"
import type Anthropic from "@anthropic-ai/sdk"
import { ApiError } from "@/lib/api/errors"
import { hojeISO, hojePorExtenso } from "./formato"

// Histórico e instruções do assistente. Funções puras, sem banco, para dar para testar.

type MensagemDaApi = Anthropic.Beta.Messages.BetaMessageParam

export const LIMITES = {
  /** Mensagens anteriores que vão para a IA. O histórico mais antigo fica só na tela. */
  mensagensNoHistorico: 12,
  /** Tamanho da pergunta. */
  caracteresPorMensagem: 1000,
  /**
   * Respostas anteriores do assistente no histórico. Bem maior que a pergunta: cortada no meio, a
   * IA acha que errou e inventa correções (visto no teste real).
   */
  caracteresPorResposta: 6000,
  /** Teto da resposta final (as respostas pedidas são curtas). */
  maxTokens: 2048,
  /** Chamadas à API por pergunta, contando as idas e vindas das ferramentas. */
  maxIteracoes: 6,
}

export interface MensagemDoChat {
  papel: "usuario" | "assistente"
  texto: string
}

const PAPEL: Record<string, string> = {
  ADMIN: "administrador(a) da plataforma",
  SECRETARY: "secretaria da escola",
  TEACHER: "professor(a)",
}

/** Marca o fim de uma resposta antiga encurtada no histórico; as instruções explicam o que é. */
export const MARCA_DE_CORTE = "[resposta encurtada no histórico]"

/**
 * O histórico que vai para a IA: as últimas mensagens, começando por uma pergunta, sem duas falas
 * seguidas do mesmo lado e com tamanho limitado. A última precisa ser do usuário.
 */
export function prepararHistorico(mensagens: MensagemDoChat[]): MensagemDaApi[] {
  const recentes = mensagens.slice(-LIMITES.mensagensNoHistorico)
  while (recentes.length > 0 && recentes[0].papel !== "usuario") recentes.shift()

  const historico: { role: "user" | "assistant"; content: string }[] = []
  for (const { papel, texto } of recentes) {
    const role = papel === "usuario" ? "user" : "assistant"
    const conteudo = limitar(texto.trim(), papel)
    if (!conteudo) continue
    const anterior = historico[historico.length - 1]
    if (anterior?.role === role) anterior.content = `${anterior.content}\n\n${conteudo}`
    else historico.push({ role, content: conteudo })
  }

  if (historico.length === 0 || historico[historico.length - 1].role !== "user") {
    throw new ApiError(400, "Envie uma pergunta para o assistente.")
  }
  return historico
}

function limitar(texto: string, papel: MensagemDoChat["papel"]): string {
  if (papel === "usuario") return texto.slice(0, LIMITES.caracteresPorMensagem)
  if (texto.length <= LIMITES.caracteresPorResposta) return texto
  return `${texto.slice(0, LIMITES.caracteresPorResposta)}…\n${MARCA_DE_CORTE}`
}

export function montarSistema(dados: { nome: string; papel: string; escola: string; fuso: string; agora?: Date }): string {
  const { nome, papel, escola, fuso, agora = new Date() } = dados
  return `Você é o assistente do ${NOME_DO_PRODUTO}, a plataforma de comunicação entre a escola e as famílias, na escola "${escola}".
Você conversa com ${nome}, ${PAPEL[papel] ?? "da equipe da escola"}.
Hoje é ${hojePorExtenso(fuso, agora)} (${hojeISO(fuso, agora)}). Use esta data para entender "hoje", "amanhã", "esta semana" e "este mês". A semana vai de segunda a domingo.

O que você faz:
- Responde perguntas sobre turmas, alunos, comunicados (quem leu e quem confirmou) e atividades (lições de casa, recados e eventos), usando as ferramentas.
- Você só consulta. Não cria, não altera e não envia nada. Se pedirem para criar ou enviar um comunicado ou uma lição, explique que, por enquanto, você só faz consultas, e que isso se faz no menu Comunicação ou Atividades.

Regras:
- Use sempre as ferramentas para buscar os dados. Nunca invente nomes, números ou datas. Se a ferramenta não trouxer o dado, diga que não encontrou.
- As ferramentas já mostram só o que ${nome} tem permissão para ver. Se algo não aparecer, diga que não encontrou entre os dados que essa pessoa acessa.
- Para saber quem não leu ou não confirmou um comunicado, encontre o comunicado com listar_comunicados e depois use pendencias_do_comunicado com o id dele.
- Se a pergunta for ambígua (por exemplo, várias turmas ou comunicados parecidos), mostre as opções e pergunte qual é.
- Não mostre ids internos na resposta.
- Se a pergunta não tiver relação com a escola, diga em uma frase que você ajuda com consultas do ${NOME_DO_PRODUTO}.
- Respostas suas muito longas podem aparecer no histórico terminando em "${MARCA_DE_CORTE}". Foi o sistema que encurtou, não um erro seu: não peça desculpas nem corrija por isso.

Como responder:
- Português do Brasil, direto e curto, como uma colega da secretaria responderia.
- Texto simples, sem markdown: nada de títulos, negrito ou tabelas. Para listas, use uma linha por item começando com "- ".
- Datas no formato dd/mm, com o dia da semana quando ajudar.
- Se a lista for longa, mostre os primeiros itens e diga quantos faltam.`
}

