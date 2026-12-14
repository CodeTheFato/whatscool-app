import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import type { AuthUser } from "@/lib/api/auth"
import { codigoConfere, gerarCodigo, hashDoCodigo } from "@/lib/acesso/tokens"
import { mascararCelular, normalizarCelular } from "@/lib/acesso/destino"
import { exigirDentroDoLimite, registrarTentativa, HORA, MINUTO } from "@/lib/acesso/limite"
import { enviarAvisoDeTrocaWhatsapp, enviarCodigoWhatsapp } from "@/lib/whatsapp/meta"
import { ConviteService } from "./convite.service"
import { ImplantacaoService } from "./implantacao.service"
import { TENTATIVAS_POR_CODIGO, VALIDADE_DO_CODIGO_MS } from "./acesso.service"

// Troca de celular do responsável (docs/domain/acesso.md, "Situações especiais").
// O celular é a chave da conta: a troca exige um código no número novo e avisa o número antigo.

function mesmoNome(a: string, b: string) {
  return a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR")
}

export const CelularService = {
  // O próprio responsável, logado: manda um código para o número novo
  async pedirTroca(user: AuthUser, entrada: string, ip: string) {
    if (user.role !== "PARENT") throw new ApiError(403, "Só o responsável troca o celular por aqui")
    const novo = normalizarCelular(entrada ?? "")
    if (!novo) throw new ApiError(400, "Informe o celular novo com DDD")
    if (novo === user.phone) throw new ApiError(400, "Este já é o seu celular cadastrado")

    await exigirDentroDoLimite(
      [
        { chave: `codigo:${novo}`, maximo: 1, janelaMs: MINUTO },
        { chave: `troca:${user.id}`, maximo: 5, janelaMs: HORA },
        { chave: `codigo-ip:${ip}`, maximo: 20, janelaMs: HORA },
      ],
      "Espere um pouco antes de pedir outro código.",
    )
    await registrarTentativa(`codigo:${novo}`, `troca:${user.id}`, `codigo-ip:${ip}`)

    const codigo = gerarCodigo()
    const pedido = await prisma.loginCode.create({
      data: {
        purpose: "PHONE_CHANGE",
        channel: "WHATSAPP",
        destination: novo,
        userId: user.id,
        codeHash: hashDoCodigo(novo, codigo),
        expiresAt: new Date(Date.now() + VALIDADE_DO_CODIGO_MS),
      },
    })
    const envio = await enviarCodigoWhatsapp(novo, codigo)
    if (!envio.enviado) {
      await prisma.loginCode.delete({ where: { id: pedido.id } })
      throw new ApiError(502, `Não foi possível enviar o código: ${envio.motivo}`)
    }
    return { pedidoId: pedido.id, contato: mascararCelular(novo) }
  },

  async confirmarTroca(user: AuthUser, body: { pedidoId: string; codigo: string }) {
    const pedido = body.pedidoId ? await prisma.loginCode.findUnique({ where: { id: body.pedidoId } }).catch(() => null) : null
    const invalido = new ApiError(400, "Código incorreto ou vencido")
    if (!pedido || pedido.purpose !== "PHONE_CHANGE" || pedido.userId !== user.id || pedido.usedAt || pedido.expiresAt < new Date()) {
      throw invalido
    }
    if (pedido.attempts >= TENTATIVAS_POR_CODIGO) throw new ApiError(400, "Muitas tentativas com este código. Peça um código novo.")
    if (!codigoConfere(pedido.destination, body.codigo ?? "", pedido.codeHash)) {
      await prisma.loginCode.update({ where: { id: pedido.id }, data: { attempts: { increment: 1 } } })
      throw invalido
    }

    // O celular da sessão pode estar velho: vale o do banco
    const atual = await prisma.user.findUnique({ where: { id: user.id }, select: { phone: true, name: true } })
    const antigo = atual?.phone ?? null
    const novo = pedido.destination
    // A mesma pessoa em outras escolas: mesmo celular antigo e mesmo nome
    const contas = antigo
      ? (await prisma.user.findMany({ where: { role: "PARENT", phone: antigo }, select: { id: true, name: true, schoolId: true } })).filter(
          (c) => c.id === user.id || mesmoNome(c.name, atual?.name ?? user.name),
        )
      : [{ id: user.id, name: user.name, schoolId: user.schoolId }]

    const agora = new Date()
    await prisma.$transaction([
      prisma.loginCode.update({ where: { id: pedido.id }, data: { usedAt: agora, verifiedAt: agora } }),
      prisma.user.updateMany({ where: { id: { in: contas.map((c) => c.id) } }, data: { phone: novo, phoneVerifiedAt: agora } }),
      prisma.phoneChange.createMany({
        data: contas.map((c) => ({ userId: c.id, oldPhone: antigo, newPhone: novo, source: "SELF", changedById: user.id })),
      }),
    ])

    if (antigo) {
      const escola = await prisma.school.findUnique({ where: { id: user.schoolId }, select: { name: true } })
      await enviarAvisoDeTrocaWhatsapp(antigo, escola?.name ?? "sua escola")
    }
    return { celular: mascararCelular(novo), contasAtualizadas: contas.length }
  },

  // A escola trocou o celular no cadastro do aluno: registra, derruba as sessões, avisa o número antigo
  // e manda o convite para o número novo (se a escola já terminou a implantação).
  async registrarTrocaPelaEscola(params: { userId: string; antigo: string | null; novo: string | null; autorId: string | null; schoolId: string }) {
    if (params.antigo === params.novo) return
    await prisma.$transaction([
      prisma.phoneChange.create({
        data: { userId: params.userId, oldPhone: params.antigo, newPhone: params.novo, source: "SCHOOL", changedById: params.autorId },
      }),
      prisma.user.update({ where: { id: params.userId }, data: { phoneVerifiedAt: null, sessionVersion: { increment: 1 } } }),
    ])
    if (params.antigo) {
      const escola = await prisma.school.findUnique({ where: { id: params.schoolId }, select: { name: true } })
      await enviarAvisoDeTrocaWhatsapp(params.antigo, escola?.name ?? "sua escola")
    }
    if (params.novo && (await ImplantacaoService.escolaImplantada(params.schoolId))) {
      await ConviteService.enviarSemFalhar(params.userId, params.autorId)
    }
  },
}
