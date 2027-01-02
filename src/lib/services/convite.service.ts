import { NOME_DO_PRODUTO } from "@/lib/marca"
import { hash } from "bcryptjs"
import { createElement } from "react"
import type { AuthChannel, UserRole } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { gerarToken, hashDoToken } from "@/lib/acesso/tokens"
import { mascararCelular, mascararEmail, normalizarEmail } from "@/lib/acesso/destino"
import { VERSAO_DOS_TERMOS } from "@/lib/acesso/termos"
import { urlDoApp } from "@/lib/acesso/url"
import { enviarEmail } from "@/lib/email"
import { enviarConviteWhatsapp } from "@/lib/whatsapp/meta"
import { ConviteEquipe } from "@/emails/ConviteEquipe"
import { ConviteResponsavel } from "@/emails/ConviteResponsavel"

// Convites (docs/domain/acesso.md): a escola cadastra e convida; ninguém cria conta sozinho.
// Equipe: link por e-mail (e pelo WhatsApp, se tiver celular) para criar a senha.
// Responsável: link pelo WhatsApp (ou e-mail, sem WhatsApp) que leva à confirmação por código.

export const VALIDADE_DO_CONVITE_MS = 7 * 24 * 60 * 60 * 1000
export const TAMANHO_MINIMO_DA_SENHA = 8

const PAPEIS_CONVIDADOS: UserRole[] = ["ADMIN", "SECRETARY", "TEACHER", "PARENT"]
const PAPEIS_DA_EQUIPE: UserRole[] = ["ADMIN", "SECRETARY", "TEACHER"]

export interface ResultadoDoConvite {
  enviado: boolean
  canais: AuthChannel[]
  erro: string | null
}

interface Convidado {
  id: string
  name: string
  email: string | null
  phone: string | null
  role: UserRole
  emailBouncedAt: Date | null
  school: { name: string; email: string }
}

// Por onde o convite sai. Equipe: e-mail e, com celular, WhatsApp. Responsável: WhatsApp ou, sem celular, e-mail.
export function canaisDoConvite(pessoa: Pick<Convidado, "role" | "email" | "phone" | "emailBouncedAt">): AuthChannel[] {
  const temEmail = Boolean(pessoa.email) && !pessoa.emailBouncedAt
  if (pessoa.role === "PARENT") {
    if (pessoa.phone) return ["WHATSAPP"]
    return temEmail ? ["EMAIL"] : []
  }
  const canais: AuthChannel[] = []
  if (temEmail) canais.push("EMAIL")
  if (pessoa.phone) canais.push("WHATSAPP")
  return canais
}

async function carregarConvidado(userId: string): Promise<Convidado> {
  const pessoa = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      emailBouncedAt: true,
      school: { select: { name: true, email: true } },
    },
  })
  if (!pessoa) throw new ApiError(404, "Pessoa não encontrada")
  return pessoa
}

export const ConviteService = {
  // Cria um link novo (o anterior deixa de valer) e envia pelos canais da pessoa.
  async enviar(userId: string, autorId: string | null): Promise<ResultadoDoConvite> {
    const pessoa = await carregarConvidado(userId)
    if (!PAPEIS_CONVIDADOS.includes(pessoa.role)) {
      throw new ApiError(400, "Aluno não recebe convite no MVP")
    }
    const canais = canaisDoConvite(pessoa)
    if (canais.length === 0) {
      return { enviado: false, canais: [], erro: "Sem celular nem e-mail para enviar o convite" }
    }

    const { token, hash: tokenHash } = gerarToken()
    const convite = await prisma.$transaction(async (tx) => {
      await tx.authToken.deleteMany({ where: { userId, purpose: "INVITE", usedAt: null } })
      return tx.authToken.create({
        data: {
          userId,
          purpose: "INVITE",
          tokenHash,
          expiresAt: new Date(Date.now() + VALIDADE_DO_CONVITE_MS),
          createdById: autorId,
        },
      })
    })

    const link = urlDoApp(`/convite/${token}`)
    const enviados: AuthChannel[] = []
    const erros: string[] = []

    for (const canal of canais) {
      if (canal === "EMAIL") {
        const ehResponsavel = pessoa.role === "PARENT"
        const resultado = await enviarEmail({
          para: pessoa.email!,
          assunto: ehResponsavel
            ? `${pessoa.school.name} agora usa o ${NOME_DO_PRODUTO}`
            : `${pessoa.school.name} convidou você para o ${NOME_DO_PRODUTO}`,
          react: ehResponsavel
            ? createElement(ConviteResponsavel, { nome: pessoa.name, escola: pessoa.school.name, link })
            : createElement(ConviteEquipe, { nome: pessoa.name, escola: pessoa.school.name, papel: pessoa.role, link }),
          responderPara: pessoa.school.email,
          chaveDeIdempotencia: `convite-${convite.id}`,
          registro: { tipo: "convite", link },
        })
        if (resultado.enviado) enviados.push("EMAIL")
        else erros.push(`E-mail: ${resultado.motivo}`)
      } else {
        const resultado = await enviarConviteWhatsapp(pessoa.phone!, { nome: pessoa.name, escola: pessoa.school.name, token })
        if (resultado.enviado) enviados.push("WHATSAPP")
        else erros.push(`WhatsApp: ${resultado.motivo}`)
      }
    }

    const erro = erros.length > 0 ? erros.join(" · ") : null
    await prisma.authToken.update({
      where: { id: convite.id },
      data: { sentVia: enviados, sentAt: enviados.length > 0 ? new Date() : null, sendError: erro },
    })
    console.info(`[convite] userId=${userId} canais=${enviados.join(",") || "nenhum"}${erro ? " com erro" : ""}`)
    return { enviado: enviados.length > 0, canais: enviados, erro }
  },

  // Envia sem derrubar o cadastro que o chamou: um erro de envio fica no painel de convites.
  async enviarSemFalhar(userId: string, autorId: string | null): Promise<ResultadoDoConvite> {
    try {
      return await ConviteService.enviar(userId, autorId)
    } catch (erro) {
      console.error(`[convite] Falha ao enviar. userId=${userId}`, erro instanceof Error ? erro.message : erro)
      return { enviado: false, canais: [], erro: "Não foi possível enviar o convite" }
    }
  },

  // O que a página /convite/[token] mostra. Responde o mesmo "inválido" para link vencido, usado ou inexistente.
  async abrir(token: string) {
    const convite = await prisma.authToken.findUnique({
      where: { tokenHash: hashDoToken(token) },
      include: { user: { include: { school: { select: { name: true } } } } },
    })
    if (!convite || convite.purpose !== "INVITE" || convite.usedAt || convite.expiresAt < new Date()) {
      return { valido: false as const }
    }
    const pessoa = convite.user
    const ehResponsavel = pessoa.role === "PARENT"
    return {
      valido: true as const,
      tipo: ehResponsavel ? ("CODIGO" as const) : ("SENHA" as const),
      nome: pessoa.name,
      papel: pessoa.role,
      escola: pessoa.school.name,
      // Equipe vê o e-mail inteiro (é o login); responsável vê o contato mascarado (o link pode ter sido encaminhado)
      email: ehResponsavel ? null : pessoa.email,
      contatoMascarado: ehResponsavel
        ? pessoa.phone
          ? mascararCelular(pessoa.phone)
          : pessoa.email
            ? mascararEmail(pessoa.email)
            : null
        : null,
      jaAtivo: pessoa.isActive,
    }
  },

  // Equipe: cria a senha pelo link e aceita os termos. Devolve o e-mail para o login automático.
  async aceitarEquipe(body: { token: string; senha: string; aceitouTermos: boolean }) {
    if (!body.aceitouTermos) throw new ApiError(400, "Aceite os termos de uso para continuar")
    if (!body.senha || body.senha.length < TAMANHO_MINIMO_DA_SENHA) {
      throw new ApiError(400, `A senha precisa ter pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres`)
    }
    const convite = await prisma.authToken.findUnique({
      where: { tokenHash: hashDoToken(body.token) },
      include: { user: true },
    })
    if (!convite || convite.purpose !== "INVITE" || convite.usedAt || convite.expiresAt < new Date()) {
      throw new ApiError(400, "Este convite venceu ou já foi usado. Peça um novo para a secretaria.")
    }
    const pessoa = convite.user
    if (!PAPEIS_DA_EQUIPE.includes(pessoa.role) || !pessoa.email) {
      throw new ApiError(400, "Este convite é de responsável: entre com o código enviado ao seu celular")
    }

    const senha = await hash(body.senha, 10)
    await prisma.$transaction([
      prisma.user.update({
        where: { id: pessoa.id },
        data: {
          password: senha,
          isActive: true,
          email: normalizarEmail(pessoa.email),
          sessionVersion: { increment: 1 },
        },
      }),
      prisma.authToken.update({ where: { id: convite.id }, data: { usedAt: new Date() } }),
      prisma.consent.create({
        data: { userId: pessoa.id, termsVersion: VERSAO_DOS_TERMOS, channel: "WEB", whatsappOptIn: Boolean(pessoa.phone) },
      }),
    ])
    return { email: normalizarEmail(pessoa.email), schoolId: pessoa.schoolId }
  },
}
