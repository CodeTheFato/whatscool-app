// Importa direto dos arquivos (não de @/lib/api): o índice carrega o NextAuth, que quebra os testes de unidade
import type { AuthUser } from "@/lib/api/auth"
import { ApiError } from "@/lib/api/errors"
import { fusoValido } from "@/lib/assistant/formato"
import { prisma } from "@/lib/prisma"
import {
  avisoDeCota,
  conferirCota,
  diaDeHoje,
  mesDaCota,
  somarChamadas,
  USOS_POR_RECURSO,
  type RecursoDeIA,
  type SituacaoDaCota,
  type TokensDaChamada,
} from "@/lib/uso-ia/regras"

// Cota de IA da escola: confere antes de chamar a IA e registra depois. As regras (preços, pesos,
// mês da cota) ficam em src/lib/uso-ia/regras.ts; os relatórios, em src/lib/queries/uso-ia.ts.

/** O que os painéis do assistente e do gerador de lição mostram antes de a pessoa pedir. */
export interface CotaParaTela {
  limite: number
  usados: number
  restantes: number
  /** Por que o pedido não pode seguir: IA desligada, cota do mês ou limite do dia da pessoa */
  bloqueio: string | null
  /** "Restam 180 usos de IA da escola este mês." perto do fim da cota */
  aviso: string | null
}

async function situacao(user: AuthUser, agora = new Date()): Promise<SituacaoDaCota> {
  const escola = await prisma.school.findUnique({
    where: { id: user.schoolId },
    select: { aiEnabled: true, aiMonthlyLimit: true, timezone: true },
  })
  if (!escola) throw new ApiError(404, "Escola não encontrada")

  const fuso = fusoValido(escola.timezone)
  const mes = mesDaCota(fuso, agora)
  const hoje = diaDeHoje(fuso, agora)
  const daPessoaHoje = { userId: user.id, createdAt: { gte: hoje.inicio, lt: hoje.fim } }
  const [doMes, daPessoa, falhasDaPessoa] = await Promise.all([
    prisma.aiUsage.aggregate({
      where: { schoolId: user.schoolId, createdAt: { gte: mes.inicio, lt: mes.fim } },
      _sum: { units: true },
    }),
    prisma.aiUsage.aggregate({ where: daPessoaHoje, _sum: { units: true } }),
    // Pedido que falhou não desconta da escola, mas conta 1 no limite do dia da pessoa (contra abuso)
    prisma.aiUsage.count({ where: { ...daPessoaHoje, units: 0 } }),
  ])

  return {
    ativa: escola.aiEnabled,
    limiteMensal: escola.aiMonthlyLimit,
    usadosNoMes: doMes._sum.units ?? 0,
    usadosHojePelaPessoa: (daPessoa._sum.units ?? 0) + falhasDaPessoa,
    renovaEm: mes.fim,
    fuso,
  }
}

export const AiUsageService = {
  async cota(user: AuthUser, recurso: RecursoDeIA): Promise<CotaParaTela> {
    const atual = await situacao(user)
    return {
      limite: atual.limiteMensal,
      usados: atual.usadosNoMes,
      restantes: Math.max(0, atual.limiteMensal - atual.usadosNoMes),
      bloqueio: conferirCota(atual, recurso)?.mensagem ?? null,
      aviso: avisoDeCota(atual),
    }
  },

  /** Antes de chamar a IA. Bloqueado, lança o erro com a mensagem para a pessoa, e nada é gasto. */
  async conferir(user: AuthUser, recurso: RecursoDeIA): Promise<void> {
    const bloqueio = conferirCota(await situacao(user), recurso)
    if (bloqueio) throw new ApiError(bloqueio.status, bloqueio.mensagem)
  },

  /**
   * Depois de chamar a IA, com o `usage` de cada chamada. Pedido que falhou fica registrado (o
   * custo existiu) com 0 usos. Uma falha ao gravar não derruba a resposta que a pessoa já tem.
   */
  async registrar(dados: {
    user: AuthUser
    recurso: RecursoDeIA
    modelo: string
    chamadas: TokensDaChamada[]
    deuCerto: boolean
  }): Promise<void> {
    const { user, recurso, modelo, chamadas, deuCerto } = dados
    if (chamadas.length === 0) return
    const total = somarChamadas(modelo, chamadas)
    const usos = deuCerto ? USOS_POR_RECURSO[recurso] : 0

    console.info(
      `[uso-ia] recurso=${recurso} papel=${user.role} modelo=${modelo} chamadas=${total.chamadas} ` +
        `tokens_entrada=${total.tokensDeEntrada} tokens_saida=${total.tokensDeSaida} ` +
        `cache_lido=${total.tokensLidosDoCache} cache_gravado=${total.tokensGravadosNoCache} ` +
        `custo_usd=${total.custoUsd.toFixed(6)} usos=${usos}`,
    )
    try {
      await prisma.aiUsage.create({
        data: {
          schoolId: user.schoolId,
          userId: user.id,
          feature: recurso,
          model: modelo,
          calls: total.chamadas,
          inputTokens: total.tokensDeEntrada,
          outputTokens: total.tokensDeSaida,
          cacheReadTokens: total.tokensLidosDoCache,
          cacheWriteTokens: total.tokensGravadosNoCache,
          costUsd: total.custoUsd.toFixed(6),
          units: usos,
        },
      })
    } catch (erro) {
      console.error(`[uso-ia] não foi possível registrar o uso (escola=${user.schoolId} recurso=${recurso})`, erro)
    }
  },

  /** O admin da plataforma liga ou desliga a IA da escola e muda a cota mensal. */
  async configurar(schoolId: string, mudancas: { ativa?: boolean; limiteMensal?: number }) {
    const existe = await prisma.school.findUnique({ where: { id: schoolId }, select: { id: true } })
    if (!existe) throw new ApiError(404, "Escola não encontrada")
    return prisma.school.update({
      where: { id: schoolId },
      data: { aiEnabled: mudancas.ativa, aiMonthlyLimit: mudancas.limiteMensal },
      select: { aiEnabled: true, aiMonthlyLimit: true },
    })
  },
}
