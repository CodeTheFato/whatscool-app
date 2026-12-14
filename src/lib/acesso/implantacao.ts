import { prisma } from "@/lib/prisma"

// A escola em implantação (schools.onboarded_at vazio) não manda aviso pelo WhatsApp nem convite
// automático no cadastro: a secretaria revisa e envia os convites em lote (docs/domain/acesso.md).
export async function escolaImplantada(schoolId: string): Promise<boolean> {
  const escola = await prisma.school.findUnique({ where: { id: schoolId }, select: { onboardedAt: true } })
  return Boolean(escola?.onboardedAt)
}
