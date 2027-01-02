import { NOME_DO_PRODUTO } from "@/lib/marca"
import { randomUUID } from "crypto"
import { createElement } from "react"
import type { AuthChannel } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { codigoConfere, gerarCodigo, gerarToken, hashDoCodigo, hashDoToken } from "@/lib/acesso/tokens"
import { lerDestino, mascararDestino, type Destino } from "@/lib/acesso/destino"
import { exigirDentroDoLimite, registrarTentativa, HORA, MINUTO } from "@/lib/acesso/limite"
import { VERSAO_DOS_TERMOS } from "@/lib/acesso/termos"
import { enviarEmail } from "@/lib/email"
import { enviarCodigoWhatsapp } from "@/lib/whatsapp/meta"
import { CodigoDeAcesso } from "@/emails/CodigoDeAcesso"

// Entrada do responsável sem senha (docs/domain/acesso.md):
// 1. pedirCodigo: o código de 6 dígitos vai para o celular (WhatsApp) ou, sem WhatsApp, para o e-mail;
// 2. verificarCodigo: o código certo vira um ticket de 15 minutos e a lista de contas daquele contato;
// 3. concluirEntrada (pelo NextAuth): escolhe a conta, confirma a data de nascimento de um filho num
//    aparelho novo e, no primeiro acesso, aceita os termos.

export const VALIDADE_DO_CODIGO_MS = 10 * MINUTO
export const VALIDADE_DO_TICKET_MS = 15 * MINUTO
export const TENTATIVAS_POR_CODIGO = 5
export const TENTATIVAS_DE_NASCIMENTO = 3
export const COOKIE_DO_APARELHO = "wsc_aparelho"

export interface ContaDoTicket {
  userId: string
  nome: string
  escola: string
  filhos: string[]
  primeiroAcesso: boolean
  precisaNascimento: boolean
}

// Contas de responsável ligadas a um celular ou e-mail, em qualquer escola
function contasDoDestino(destino: { canal: AuthChannel; valor: string }) {
  return prisma.user.findMany({
    where: {
      role: "PARENT",
      ...(destino.canal === "WHATSAPP"
        ? { phone: destino.valor }
        : { email: { equals: destino.valor, mode: "insensitive" as const } }),
    },
    select: {
      id: true,
      name: true,
      isActive: true,
      phoneVerifiedAt: true,
      school: { select: { name: true } },
      parent: {
        select: {
          studentParents: {
            select: { student: { select: { dateOfBirth: true, user: { select: { name: true } } } } },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  })
}

function dataISO(data: Date): string {
  return data.toISOString().slice(0, 10)
}

async function aparelhoConhecido(userId: string, aparelho: string | null | undefined): Promise<boolean> {
  if (!aparelho) return false
  const registro = await prisma.knownDevice.findUnique({
    where: { userId_deviceHash: { userId, deviceHash: hashDoToken(aparelho) } },
    select: { id: true },
  })
  return Boolean(registro)
}

async function enviarCodigo(destino: Destino, codigo: string) {
  if (destino.canal === "WHATSAPP") return enviarCodigoWhatsapp(destino.valor, codigo)
  return enviarEmail({
    para: destino.valor,
    assunto: `Seu código de acesso ao ${NOME_DO_PRODUTO}: ${codigo}`,
    react: createElement(CodigoDeAcesso, { codigo }),
    registro: { tipo: "codigo", codigo },
  })
}

export const AcessoService = {
  // `entrada` é o que o responsável digitou; `convite`, o token do link do convite (o contato vem do cadastro).
  async pedirCodigo(body: { entrada?: string; convite?: string }, ip: string) {
    let destino: Destino | null = null
    if (body.convite) {
      const convite = await prisma.authToken.findUnique({
        where: { tokenHash: hashDoToken(body.convite) },
        include: { user: { select: { role: true, phone: true, email: true } } },
      })
      if (!convite || convite.purpose !== "INVITE" || convite.usedAt || convite.expiresAt < new Date() || convite.user.role !== "PARENT") {
        throw new ApiError(400, "Este convite venceu ou já foi usado. Entre com o seu celular.")
      }
      const { phone, email } = convite.user
      destino = phone ? { canal: "WHATSAPP", valor: phone } : email ? { canal: "EMAIL", valor: email.toLowerCase() } : null
      if (!destino) throw new ApiError(400, "A escola não cadastrou um celular ou e-mail para você")
    } else {
      destino = body.entrada ? lerDestino(body.entrada) : null
      if (!destino) throw new ApiError(400, "Informe o celular com DDD ou o e-mail")
    }

    await exigirDentroDoLimite(
      [
        { chave: `codigo:${destino.valor}`, maximo: 1, janelaMs: MINUTO },
        { chave: `codigo:${destino.valor}`, maximo: 5, janelaMs: HORA },
        // Por IP o limite é largo: operadoras de celular e o Wi-Fi da escola põem muita gente no mesmo IP.
        // O que segura abuso é o limite por número (e código só vai para número cadastrado).
        { chave: `codigo-ip:${ip}`, maximo: 100, janelaMs: HORA },
      ],
      "Espere um pouco antes de pedir outro código.",
    )
    await registrarTentativa(`codigo:${destino.valor}`, `codigo-ip:${ip}`)

    const contas = await contasDoDestino(destino)
    // Sem conta: responde igual, sem enviar nada, para não revelar quem está cadastrado
    if (contas.length === 0) {
      return { pedidoId: randomUUID(), contato: mascararDestino(destino), canal: destino.canal }
    }

    const codigo = gerarCodigo()
    const pedido = await prisma.loginCode.create({
      data: {
        purpose: "LOGIN",
        channel: destino.canal,
        destination: destino.valor,
        codeHash: hashDoCodigo(destino.valor, codigo),
        expiresAt: new Date(Date.now() + VALIDADE_DO_CODIGO_MS),
      },
    })
    const envio = await enviarCodigo(destino, codigo)
    if (!envio.enviado) {
      await prisma.loginCode.delete({ where: { id: pedido.id } })
      throw new ApiError(502, `Não foi possível enviar o código: ${envio.motivo}`)
    }
    return { pedidoId: pedido.id, contato: mascararDestino(destino), canal: destino.canal }
  },

  // O código certo devolve um ticket e as contas para escolher. Errou 5 vezes: o código deixa de valer.
  async verificarCodigo(body: { pedidoId: string; codigo: string }, ip: string, aparelho: string | null) {
    await exigirDentroDoLimite([{ chave: `verificar-ip:${ip}`, maximo: 200, janelaMs: HORA }])
    const pedido = body.pedidoId
      ? await prisma.loginCode.findUnique({ where: { id: body.pedidoId } }).catch(() => null)
      : null
    const invalido = new ApiError(400, "Código incorreto ou vencido")
    if (!pedido || pedido.purpose !== "LOGIN" || pedido.usedAt || pedido.verifiedAt || pedido.expiresAt < new Date()) {
      await registrarTentativa(`verificar-ip:${ip}`)
      throw invalido
    }
    if (pedido.attempts >= TENTATIVAS_POR_CODIGO) {
      throw new ApiError(400, "Muitas tentativas com este código. Peça um código novo.")
    }
    if (!codigoConfere(pedido.destination, body.codigo ?? "", pedido.codeHash)) {
      await prisma.loginCode.update({ where: { id: pedido.id }, data: { attempts: { increment: 1 } } })
      await registrarTentativa(`verificar-ip:${ip}`)
      throw invalido
    }

    const { token: ticket, hash: ticketHash } = gerarToken()
    await prisma.loginCode.update({ where: { id: pedido.id }, data: { verifiedAt: new Date(), ticketHash } })

    const contas = await contasDoDestino({ canal: pedido.channel, valor: pedido.destination })
    const lista: ContaDoTicket[] = []
    for (const conta of contas) {
      const filhos = conta.parent?.studentParents ?? []
      lista.push({
        userId: conta.id,
        nome: conta.name,
        escola: conta.school.name,
        filhos: filhos.map((sp) => sp.student.user.name.split(" ")[0]),
        primeiroAcesso: !conta.isActive,
        precisaNascimento: filhos.length > 0 && !(await aparelhoConhecido(conta.id, aparelho)),
      })
    }
    return { ticket, contas: lista }
  },

  // Chamado pelo provedor "codigo" do NextAuth. Devolve o usuário que entra.
  async concluirEntrada(body: { ticket: string; userId: string; nascimento?: string; aceitouTermos?: boolean }, aparelho: string | null) {
    const pedido = body.ticket
      ? await prisma.loginCode.findUnique({ where: { ticketHash: hashDoToken(body.ticket) } })
      : null
    const vencido = new Error("A confirmação venceu. Peça um código novo.")
    if (!pedido || pedido.purpose !== "LOGIN" || pedido.usedAt || !pedido.verifiedAt) throw vencido
    if (pedido.verifiedAt.getTime() + VALIDADE_DO_TICKET_MS < Date.now()) throw vencido
    if (pedido.ticketAttempts >= TENTATIVAS_DE_NASCIMENTO) throw vencido

    const contas = await contasDoDestino({ canal: pedido.channel, valor: pedido.destination })
    const conta = contas.find((c) => c.id === body.userId)
    if (!conta) throw new Error("Conta não encontrada para este contato")

    const filhos = conta.parent?.studentParents ?? []
    if (filhos.length > 0 && !(await aparelhoConhecido(conta.id, aparelho))) {
      const datas = new Set(filhos.map((sp) => dataISO(sp.student.dateOfBirth)))
      if (!body.nascimento || !datas.has(body.nascimento)) {
        const atualizado = await prisma.loginCode.update({
          where: { id: pedido.id },
          data: { ticketAttempts: { increment: 1 } },
        })
        throw new Error(
          atualizado.ticketAttempts >= TENTATIVAS_DE_NASCIMENTO
            ? "A data não confere. Peça um código novo ou fale com a secretaria."
            : "A data de nascimento não confere com a de nenhum dos seus filhos.",
        )
      }
    }

    const primeiroAcesso = !conta.isActive
    if (primeiroAcesso && !body.aceitouTermos) throw new Error("Aceite os termos de uso para continuar")

    const agora = new Date()
    const pelaMeta = pedido.channel === "WHATSAPP"
    const usuario = await prisma.$transaction(async (tx) => {
      await tx.loginCode.update({ where: { id: pedido.id }, data: { usedAt: agora } })
      if (primeiroAcesso) {
        await tx.consent.create({
          data: { userId: conta.id, termsVersion: VERSAO_DOS_TERMOS, channel: "WEB", whatsappOptIn: pelaMeta },
        })
        await tx.authToken.updateMany({ where: { userId: conta.id, purpose: "INVITE", usedAt: null }, data: { usedAt: agora } })
      }
      if (aparelho) {
        await tx.knownDevice.upsert({
          where: { userId_deviceHash: { userId: conta.id, deviceHash: hashDoToken(aparelho) } },
          create: { userId: conta.id, deviceHash: hashDoToken(aparelho) },
          update: { lastSeenAt: agora },
        })
      }
      return tx.user.update({
        where: { id: conta.id },
        data: {
          isActive: true,
          lastLoginAt: agora,
          ...(pelaMeta && !conta.phoneVerifiedAt ? { phoneVerifiedAt: agora } : {}),
        },
        include: { school: { select: { name: true } } },
      })
    })
    return usuario
  },
}
