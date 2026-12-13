import { fusoValido, hojeISO } from "@/lib/assistant/formato"
import { prisma } from "@/lib/prisma"
import {
  cotacaoDoDolar,
  mesDaCota,
  nomeDoMes,
  PADROES,
  porcentagemUsada,
  ultimosMeses,
  type RecursoDeIA,
} from "@/lib/uso-ia/regras"

// Relatórios do uso de IA: o painel da plataforma (admin) e o de uma escola (admin e secretaria).
// O custo em dólar só vai para a tela do admin; a escola vê usos.

const FUSO_DA_PLATAFORMA = "America/Sao_Paulo"

const PAPEL: Record<string, string> = {
  ADMIN: "Admin da plataforma",
  SECRETARY: "Secretaria",
  TEACHER: "Professor(a)",
  PARENT: "Responsável",
}

export interface EscolaNoPainel {
  id: string
  nome: string
  cidade: string
  ativa: boolean
  limite: number
  usos: number
  pedidos: number
  custoUsd: number
  porcentagem: number
  emAlerta: boolean
}

/** Todas as escolas no mês atual de cada uma (o fuso da escola define quando o mês vira). */
export async function getPainelDeIA(agora = new Date()) {
  const escolas = await prisma.school.findMany({
    select: { id: true, name: true, city: true, state: true, timezone: true, aiEnabled: true, aiMonthlyLimit: true },
    orderBy: { name: "asc" },
  })

  // Uma consulta por fuso (quase sempre um só)
  const porFuso = new Map<string, string[]>()
  for (const escola of escolas) {
    const fuso = fusoValido(escola.timezone)
    porFuso.set(fuso, [...(porFuso.get(fuso) ?? []), escola.id])
  }
  const somas = new Map<string, { usos: number; pedidos: number; custoUsd: number }>()
  await Promise.all(
    [...porFuso].map(async ([fuso, ids]) => {
      const mes = mesDaCota(fuso, agora)
      const grupos = await prisma.aiUsage.groupBy({
        by: ["schoolId"],
        where: { schoolId: { in: ids }, createdAt: { gte: mes.inicio, lt: mes.fim } },
        _sum: { units: true, costUsd: true },
        _count: { _all: true },
      })
      for (const grupo of grupos) {
        somas.set(grupo.schoolId, {
          usos: grupo._sum.units ?? 0,
          pedidos: grupo._count._all,
          custoUsd: Number(grupo._sum.costUsd ?? 0),
        })
      }
    }),
  )

  const linhas: EscolaNoPainel[] = escolas.map((escola) => {
    const soma = somas.get(escola.id) ?? { usos: 0, pedidos: 0, custoUsd: 0 }
    const porcentagem = porcentagemUsada(soma.usos, escola.aiMonthlyLimit)
    return {
      id: escola.id,
      nome: escola.name,
      cidade: `${escola.city} - ${escola.state}`,
      ativa: escola.aiEnabled,
      limite: escola.aiMonthlyLimit,
      ...soma,
      porcentagem,
      emAlerta: escola.aiEnabled && porcentagem >= PADROES.alertaEmPorcentagem,
    }
  })
  // Quem gasta mais aparece primeiro
  linhas.sort((a, b) => b.custoUsd - a.custoUsd || b.usos - a.usos || a.nome.localeCompare(b.nome))

  const cotacao = cotacaoDoDolar()
  const custoUsd = linhas.reduce((total, linha) => total + linha.custoUsd, 0)
  return {
    mes: nomeDoMes(mesDaCota(FUSO_DA_PLATAFORMA, agora), FUSO_DA_PLATAFORMA),
    cotacao,
    totais: {
      custoUsd,
      custoBrl: custoUsd * cotacao,
      usos: linhas.reduce((total, linha) => total + linha.usos, 0),
      pedidos: linhas.reduce((total, linha) => total + linha.pedidos, 0),
      escolasEmAlerta: linhas.filter((linha) => linha.emAlerta).length,
    },
    escolas: linhas,
  }
}

export interface PessoaNoRelatorio {
  nome: string
  papel: string
  perguntas: number
  licoes: number
  usos: number
  custoUsd: number
}

export interface RelatorioDeIA {
  escola: { id: string; nome: string; ativa: boolean; limite: number }
  mes: string
  renovaEm: Date
  fuso: string
  usos: number
  restantes: number
  porcentagem: number
  custoUsd: number
  porRecurso: { recurso: RecursoDeIA; pedidos: number; usos: number; custoUsd: number }[]
  porPessoa: PessoaNoRelatorio[]
  porDia: { dia: string; usos: number; pedidos: number; custoUsd: number }[]
  historico: { mes: string; usos: number; pedidos: number; custoUsd: number }[]
}

/**
 * O mês atual de uma escola: por recurso, por pessoa e por dia, e os últimos 6 meses. Os
 * pedidos que falharam entram no custo, mas não nos usos nem nas contagens de perguntas e lições.
 */
export async function getRelatorioDeIA(schoolId: string, agora = new Date()): Promise<RelatorioDeIA | null> {
  const escola = await prisma.school.findUnique({
    where: { id: schoolId },
    select: { id: true, name: true, timezone: true, aiEnabled: true, aiMonthlyLimit: true },
  })
  if (!escola) return null

  const fuso = fusoValido(escola.timezone)
  const mes = mesDaCota(fuso, agora)
  const meses = ultimosMeses(fuso, 6, agora)

  // Uma escola faz alguns milhares de pedidos por mês: dá para somar em memória
  const [registros, historico] = await Promise.all([
    prisma.aiUsage.findMany({
      where: { schoolId, createdAt: { gte: mes.inicio, lt: mes.fim } },
      select: { userId: true, feature: true, units: true, costUsd: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    Promise.all(
      meses.map(async (periodo) => {
        const soma = await prisma.aiUsage.aggregate({
          where: { schoolId, createdAt: { gte: periodo.inicio, lt: periodo.fim } },
          _sum: { units: true, costUsd: true },
          _count: { _all: true },
        })
        return {
          mes: nomeDoMes(periodo, fuso),
          usos: soma._sum.units ?? 0,
          pedidos: soma._count._all,
          custoUsd: Number(soma._sum.costUsd ?? 0),
        }
      }),
    ),
  ])

  const ids = [...new Set(registros.map((registro) => registro.userId).filter((id): id is string => Boolean(id)))]
  const pessoas = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, role: true } })
  const pessoaPorId = new Map(pessoas.map((pessoa) => [pessoa.id, pessoa]))

  const porRecurso = new Map<RecursoDeIA, { pedidos: number; usos: number; custoUsd: number }>()
  const porPessoa = new Map<string, PessoaNoRelatorio>()
  const porDia = new Map<string, { usos: number; pedidos: number; custoUsd: number }>()
  let usos = 0
  let custoUsd = 0

  for (const registro of registros) {
    const custo = Number(registro.costUsd)
    const deuCerto = registro.units > 0
    usos += registro.units
    custoUsd += custo

    const recurso = porRecurso.get(registro.feature) ?? { pedidos: 0, usos: 0, custoUsd: 0 }
    recurso.pedidos += deuCerto ? 1 : 0
    recurso.usos += registro.units
    recurso.custoUsd += custo
    porRecurso.set(registro.feature, recurso)

    const chave = registro.userId ?? "removida"
    const cadastro = registro.userId ? pessoaPorId.get(registro.userId) : undefined
    const pessoa = porPessoa.get(chave) ?? {
      nome: cadastro?.name ?? "Conta removida",
      papel: cadastro ? (PAPEL[cadastro.role] ?? cadastro.role) : "",
      perguntas: 0,
      licoes: 0,
      usos: 0,
      custoUsd: 0,
    }
    if (deuCerto && registro.feature === "ASSISTANT") pessoa.perguntas += 1
    if (deuCerto && registro.feature === "LESSON") pessoa.licoes += 1
    pessoa.usos += registro.units
    pessoa.custoUsd += custo
    porPessoa.set(chave, pessoa)

    const dia = hojeISO(fuso, registro.createdAt)
    const doDia = porDia.get(dia) ?? { usos: 0, pedidos: 0, custoUsd: 0 }
    doDia.usos += registro.units
    doDia.pedidos += deuCerto ? 1 : 0
    doDia.custoUsd += custo
    porDia.set(dia, doDia)
  }

  return {
    escola: { id: escola.id, nome: escola.name, ativa: escola.aiEnabled, limite: escola.aiMonthlyLimit },
    mes: nomeDoMes(mes, fuso),
    renovaEm: mes.fim,
    fuso,
    usos,
    restantes: Math.max(0, escola.aiMonthlyLimit - usos),
    porcentagem: porcentagemUsada(usos, escola.aiMonthlyLimit),
    custoUsd,
    porRecurso: [...porRecurso].map(([recurso, soma]) => ({ recurso, ...soma })),
    porPessoa: [...porPessoa.values()].sort((a, b) => b.usos - a.usos || a.nome.localeCompare(b.nome)),
    porDia: [...porDia].map(([dia, soma]) => ({ dia, ...soma })).reverse(),
    // Sem os meses vazios de antes de a escola começar a usar a IA (o atual aparece sempre)
    historico: historico.slice(0, Math.max(1, historico.findLastIndex((mes) => mes.pedidos > 0) + 1)),
  }
}

/** Liga/desliga, cota e uso do mês de uma escola: o quadro de configuração do admin. */
export async function getCotaDaEscola(schoolId: string, agora = new Date()) {
  const escola = await prisma.school.findUnique({
    where: { id: schoolId },
    select: { timezone: true, aiEnabled: true, aiMonthlyLimit: true },
  })
  if (!escola) return null
  const fuso = fusoValido(escola.timezone)
  const mes = mesDaCota(fuso, agora)
  const soma = await prisma.aiUsage.aggregate({
    where: { schoolId, createdAt: { gte: mes.inicio, lt: mes.fim } },
    _sum: { units: true },
  })
  const usos = soma._sum.units ?? 0
  return {
    ativa: escola.aiEnabled,
    limite: escola.aiMonthlyLimit,
    usos,
    porcentagem: porcentagemUsada(usos, escola.aiMonthlyLimit),
    mes: nomeDoMes(mes, fuso),
  }
}
