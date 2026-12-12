import type Anthropic from "@anthropic-ai/sdk"
import { ApiError, type AuthUser } from "@/lib/api"
import { criarFerramentas } from "@/lib/assistant/ferramentas"
import { LIMITES, montarSistema, prepararHistorico, type MensagemDoChat } from "@/lib/assistant/conversa"
import { fusoValido } from "@/lib/assistant/formato"
import { prisma } from "@/lib/prisma"
import { obterCliente, traduzirErro } from "@/lib/services/ai.service"

export { LIMITES, type MensagemDoChat }

type RespostaDaApi = Anthropic.Beta.Messages.BetaMessage
type BlocoDeTexto = Anthropic.Beta.Messages.BetaTextBlock

// Assistente da escola, primeira fase: só consultas, para a equipe (secretaria e professores).
// O modelo padrão é o mais barato da família; ASSISTENTE_MODELO troca sem mexer no código.
const MODELO_PADRAO = "claude-haiku-5-5"

const SEM_CHAVE = "O assistente não está configurado neste ambiente. Avise o suporte para ativá-lo."
const SEM_CREDITO = "O assistente está indisponível no momento. Avise a coordenação da escola."
const NAO_TERMINOU = "Não consegui terminar essa consulta. Tente uma pergunta mais específica, como o nome da turma ou o período."

export const AssistantService = {
  async responder(user: AuthUser, mensagens: MensagemDoChat[]): Promise<{ resposta: string }> {
    const historico = prepararHistorico(mensagens)
    const escola = await prisma.school.findUnique({
      where: { id: user.schoolId },
      select: { name: true, timezone: true },
    })
    const fuso = fusoValido(escola?.timezone)
    const modelo = process.env.ASSISTENTE_MODELO || MODELO_PADRAO

    const execucao = obterCliente(SEM_CHAVE).beta.messages.toolRunner({
      model: modelo,
      max_tokens: LIMITES.maxTokens,
      system: montarSistema({ nome: user.name, papel: user.role, escola: escola?.name ?? "sua escola", fuso }),
      messages: historico,
      tools: criarFerramentas(user, fuso),
      max_iterations: LIMITES.maxIteracoes,
    })

    // Soma os tokens de todas as chamadas da pergunta, para medir o custo por conversa nos logs.
    let ultima: RespostaDaApi | undefined
    let chamadas = 0
    let tokensDeEntrada = 0
    let tokensDeSaida = 0
    try {
      for await (const mensagem of execucao) {
        ultima = mensagem
        chamadas += 1
        tokensDeEntrada += mensagem.usage.input_tokens
        tokensDeSaida += mensagem.usage.output_tokens
      }
    } catch (erro) {
      traduzirErro(erro, SEM_CREDITO)
    }
    console.info(
      `[assistente] papel=${user.role} modelo=${modelo} chamadas=${chamadas} ` +
        `tokens_entrada=${tokensDeEntrada} tokens_saida=${tokensDeSaida}`,
    )

    if (!ultima) throw new ApiError(502, "O assistente não respondeu agora. Tente de novo em instantes.")
    if (ultima.stop_reason === "refusal") {
      throw new ApiError(422, "O assistente não respondeu a esse pedido. Reformule a pergunta.")
    }

    const texto = ultima.content
      .filter((bloco): bloco is BlocoDeTexto => bloco.type === "text")
      .map((bloco) => bloco.text)
      .join("\n")
      .trim()
    // Parou no meio das ferramentas (limite de chamadas) ou sem texto: melhor admitir do que mostrar meia resposta
    if (!texto || ultima.stop_reason === "tool_use") return { resposta: NAO_TERMINOU }
    if (ultima.stop_reason === "max_tokens") {
      return { resposta: `${texto}…\n\n(A resposta ficou longa e foi cortada. Peça um resumo ou filtre por turma ou período.)` }
    }
    return { resposta: texto }
  },
}
