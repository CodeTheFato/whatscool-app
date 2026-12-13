import Anthropic from "@anthropic-ai/sdk"
import type { AuthUser } from "@/lib/api/auth"
import { ApiError } from "@/lib/api/errors"
import { AiUsageService } from "@/lib/services/ai-usage.service"

// Item 15 do QA: o modelo anterior (claude-sonnet-4-20250514) foi aposentado em 15/06/2026, e toda
// geração falhava. O Claude Opus 5.5 sempre raciocina antes de responder; effort "low" mantém a
// lição rápida e barata. O raciocínio conta em max_tokens, por isso a folga.
const MODELO = "claude-opus-5-5"

const SEM_CHAVE =
  "A geração de lição com IA não está configurada neste ambiente. Avise o suporte para ativá-la."

interface GenerateHomeworkParams {
  subject: string
  grade: string
  topic: string
  difficulty?: "EASY" | "MEDIUM" | "HARD"
  format?: "EXERCISES" | "TEXT" | "RESEARCH" | "PROJECT"
}

interface GenerateHomeworkResult {
  title: string
  description: string
}

const DIFFICULTY_MAP: Record<string, string> = {
  EASY: "fácil, com exercícios simples e diretos",
  MEDIUM: "moderada, com exercícios que exigem raciocínio",
  HARD: "desafiadora, com exercícios que exigem pensamento crítico",
}

const FORMAT_MAP: Record<string, string> = {
  EXERCISES: "lista de exercícios práticos",
  TEXT: "produção de texto ou redação",
  RESEARCH: "pesquisa para o aluno realizar",
  PROJECT: "projeto prático ou trabalho em grupo",
}

const SISTEMA =
  "Você é um assistente pedagógico especializado em educação brasileira (infantil e fundamental). " +
  "Seu papel é ajudar professores a criar lições de casa claras, engajantes e adequadas à faixa etária. " +
  "Sempre responda em português brasileiro."

// Saída estruturada: a API devolve JSON válido neste formato, sem texto em volta
const FORMATO_DA_LICAO = {
  type: "json_schema" as const,
  schema: {
    type: "object",
    properties: {
      title: { type: "string", description: "Título curto e claro da lição de casa, com no máximo 100 caracteres" },
      description: {
        type: "string",
        description:
          "Instruções completas para o aluno, com os exercícios ou orientações detalhadas, organizadas em linhas",
      },
    },
    required: ["title", "description"],
    additionalProperties: false,
  },
}

let cliente: Anthropic | null = null

/** Cliente da Anthropic. Sem credencial, lança a mensagem de quem pediu (gerador de lição, assistente). */
export function obterCliente(semChave = SEM_CHAVE): Anthropic {
  if (!AIService.disponivel()) {
    console.warn("[ia] pedido à IA sem ANTHROPIC_API_KEY configurada")
    throw new ApiError(503, semChave)
  }
  // Lê ANTHROPIC_API_KEY (ou ANTHROPIC_AUTH_TOKEN) do ambiente
  cliente ??= new Anthropic()
  return cliente
}

/** Erros da API da Anthropic viram mensagens que a professora entende. */
export const SEM_CREDITO =
  "A geração de lição com IA está indisponível no momento. Avise a coordenação da escola."

/**
 * Crédito pré-pago da Anthropic zerado, ou limite de gasto do workspace atingido. A API responde
 * HTTP 400 ("Your credit balance is too low…", "You have reached your specified API usage limits…")
 * ou um erro do tipo billing_error. Tentar de novo não resolve até alguém recarregar o crédito.
 */
export function semCreditoNaAnthropic(erro: unknown): erro is InstanceType<typeof Anthropic.APIError> {
  if (!(erro instanceof Anthropic.APIError)) return false
  const corpo = erro.error as { error?: { type?: string; message?: string } } | undefined
  if (corpo?.error?.type === "billing_error" || erro.status === 402) return true
  const mensagem = `${corpo?.error?.message ?? ""} ${erro.message}`
  return erro.status === 400 && /credit balance|usage limits?|billing/i.test(mensagem)
}

export function traduzirErro(erro: unknown, semCredito = SEM_CREDITO): never {
  if (erro instanceof ApiError) throw erro
  if (erro instanceof Anthropic.AuthenticationError || erro instanceof Anthropic.PermissionDeniedError) {
    console.error(`[ia] a API recusou a chave configurada (HTTP ${erro.status})`)
    throw new ApiError(503, "A chave da IA configurada no servidor foi recusada. Avise o suporte.")
  }
  if (semCreditoNaAnthropic(erro)) {
    console.error(
      `[ia] sem crédito na Anthropic ou limite de gasto atingido (HTTP ${erro.status}). ` +
        "Recarregue ou ajuste o limite no Console da Anthropic, em Billing.",
    )
    throw new ApiError(503, semCredito)
  }
  if (erro instanceof Anthropic.RateLimitError) {
    throw new ApiError(429, "A IA está recebendo muitos pedidos agora. Tente de novo em alguns segundos.")
  }
  if (erro instanceof Anthropic.APIError) {
    console.error(`[ia] erro da API da Anthropic (HTTP ${erro.status}): ${erro.message}`)
    throw new ApiError(502, "A IA não respondeu agora. Tente de novo em instantes.")
  }
  throw erro
}

export const AIService = {
  /** Se o servidor tem credencial para chamar a IA. A tela usa isso para avisar antes de a professora digitar o tema. */
  disponivel(): boolean {
    return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
  },

  async generateHomework(user: AuthUser, params: GenerateHomeworkParams): Promise<GenerateHomeworkResult> {
    const { subject, grade, topic, difficulty = "MEDIUM", format = "EXERCISES" } = params
    // Cota da escola e limite do dia da pessoa: bloqueado, a IA nem é chamada
    await AiUsageService.conferir(user, "LESSON")

    const difficultyDesc = DIFFICULTY_MAP[difficulty] || DIFFICULTY_MAP.MEDIUM
    const formatDesc = FORMAT_MAP[format] || FORMAT_MAP.EXERCISES

    let resposta: Anthropic.Message
    try {
      resposta = await obterCliente()
        .messages.stream({
          model: MODELO,
          max_tokens: 16000,
          output_config: { effort: "low", format: FORMATO_DA_LICAO },
          system: SISTEMA,
          messages: [
            {
              role: "user",
              content: `Crie uma lição de casa para alunos do ${grade}.

Disciplina: ${subject}
Tema: ${topic}
Dificuldade: ${difficultyDesc}
Formato: ${formatDesc}

Regras:
- Use linguagem adequada para a faixa etária do ${grade}
- Seja claro e objetivo nas instruções
- A descrição deve ser completa o suficiente para o aluno fazer sem ajuda adicional
- Não inclua gabarito nem respostas`,
            },
          ],
        })
        .finalMessage()
    } catch (erro) {
      traduzirErro(erro)
    }

    // A chamada custou mesmo se a lição não vier: registra sempre, e só desconta da cota se vier
    let deuCerto = false
    try {
      const licao = lerLicao(resposta)
      deuCerto = true
      return licao
    } finally {
      await AiUsageService.registrar({ user, recurso: "LESSON", modelo: MODELO, chamadas: [resposta.usage], deuCerto })
    }
  },
}

function lerLicao(resposta: Anthropic.Message): GenerateHomeworkResult {
  if (resposta.stop_reason === "refusal") {
    throw new ApiError(422, "A IA não gerou esta lição. Reformule o tema e tente de novo.")
  }
  if (resposta.stop_reason === "max_tokens") {
    throw new ApiError(502, "A resposta da IA veio incompleta. Tente de novo.")
  }

  // O primeiro bloco pode ser o raciocínio do modelo: o resultado está no bloco de texto
  const texto = resposta.content.find((bloco): bloco is Anthropic.TextBlock => bloco.type === "text")
  if (!texto) throw new ApiError(502, "A IA não devolveu a lição. Tente de novo.")

  let licao: Partial<GenerateHomeworkResult>
  try {
    licao = JSON.parse(texto.text)
  } catch {
    throw new ApiError(502, "Não foi possível ler a lição gerada pela IA. Tente de novo.")
  }

  const title = licao.title?.trim()
  const description = licao.description?.trim()
  if (!title || !description) throw new ApiError(502, "A IA devolveu uma lição incompleta. Tente de novo.")

  // O formulário aceita até 200 caracteres no título
  return { title: title.slice(0, 200), description }
}
