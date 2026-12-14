import { NextRequest, NextResponse } from "next/server"
import { Resend } from "resend"
import { prisma } from "@/lib/prisma"

// Webhook do Resend: e-mail devolvido (endereço inexistente) ou marcado como spam.
// O endereço fica marcado como "com problema" no painel de convites, e o convite para de sair por e-mail.
export async function POST(request: NextRequest) {
  const segredo = process.env.RESEND_WEBHOOK_SECRET
  if (!segredo) return NextResponse.json({ error: "Webhook de e-mail não configurado" }, { status: 503 })

  const corpo = await request.text()
  let evento
  try {
    // A verificação não chama a API: a chave só precisa existir para o construtor
    evento = new Resend(process.env.RESEND_API_KEY || "re_sem_chave").webhooks.verify({
      payload: corpo,
      headers: {
        id: request.headers.get("svix-id") ?? "",
        timestamp: request.headers.get("svix-timestamp") ?? "",
        signature: request.headers.get("svix-signature") ?? "",
      },
      webhookSecret: segredo,
    })
  } catch {
    return NextResponse.json({ error: "Assinatura inválida" }, { status: 401 })
  }

  if (evento.type === "email.bounced" || evento.type === "email.complained") {
    const enderecos = (evento.data.to ?? []).map((e) => e.toLowerCase())
    if (enderecos.length > 0) {
      const { count } = await prisma.user.updateMany({
        where: { OR: enderecos.map((email) => ({ email: { equals: email, mode: "insensitive" as const } })) },
        data: { emailBouncedAt: new Date() },
      })
      console.info(`[email] ${evento.type}: ${count} conta(s) marcada(s) com e-mail com problema`)
    }
  }
  return NextResponse.json({ ok: true })
}
