import { NOME_DO_PRODUTO } from "@/lib/marca"
import { hash } from "bcryptjs"
import { createElement } from "react"
import { prisma } from "@/lib/prisma"
import { ApiError } from "@/lib/api/errors"
import { gerarToken, hashDoToken } from "@/lib/acesso/tokens"
import { lerDestino } from "@/lib/acesso/destino"
import { exigirDentroDoLimite, registrarTentativa, HORA } from "@/lib/acesso/limite"
import { urlDoApp } from "@/lib/acesso/url"
import { enviarEmail } from "@/lib/email"
import { RedefinirSenha } from "@/emails/RedefinirSenha"
import { TAMANHO_MINIMO_DA_SENHA } from "./convite.service"

// "Esqueceu a senha?" da equipe: link de 1 hora por e-mail. Trocar a senha derruba as outras sessões.
const VALIDADE_DO_LINK_MS = HORA

export const SenhaService = {
  async pedirNovaSenha(entrada: string, ip: string) {
    const destino = lerDestino(entrada ?? "")
    if (!destino || destino.canal !== "EMAIL") throw new ApiError(400, "Informe o e-mail da sua conta")
    await exigirDentroDoLimite([
      { chave: `senha:${destino.valor}`, maximo: 3, janelaMs: HORA },
      { chave: `senha-ip:${ip}`, maximo: 10, janelaMs: HORA },
    ])
    await registrarTentativa(`senha:${destino.valor}`, `senha-ip:${ip}`)

    // Só contas já ativas e com senha; a resposta é a mesma exista ou não a conta
    const contas = await prisma.user.findMany({
      where: { email: { equals: destino.valor, mode: "insensitive" }, isActive: true, NOT: { password: "" } },
      select: { id: true, name: true },
    })
    for (const conta of contas) {
      const { token, hash: tokenHash } = gerarToken()
      await prisma.authToken.deleteMany({ where: { userId: conta.id, purpose: "PASSWORD_RESET", usedAt: null } })
      const registro = await prisma.authToken.create({
        data: { userId: conta.id, purpose: "PASSWORD_RESET", tokenHash, expiresAt: new Date(Date.now() + VALIDADE_DO_LINK_MS) },
      })
      const link = urlDoApp(`/redefinir-senha/${token}`)
      const envio = await enviarEmail({
        para: destino.valor,
        assunto: `Crie uma senha nova no ${NOME_DO_PRODUTO}`,
        react: createElement(RedefinirSenha, { nome: conta.name, link }),
        chaveDeIdempotencia: `senha-${registro.id}`,
        registro: { tipo: "nova-senha", link },
      })
      await prisma.authToken.update({
        where: { id: registro.id },
        data: envio.enviado ? { sentAt: new Date(), sentVia: ["EMAIL"] } : { sendError: envio.motivo },
      })
    }
    return { mensagem: "Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova." }
  },

  async conferirLink(token: string) {
    const registro = await prisma.authToken.findUnique({ where: { tokenHash: hashDoToken(token) }, select: { purpose: true, usedAt: true, expiresAt: true, user: { select: { name: true } } } })
    const valido = registro && registro.purpose === "PASSWORD_RESET" && !registro.usedAt && registro.expiresAt > new Date()
    return valido ? { valido: true as const, nome: registro.user.name } : { valido: false as const }
  },

  async redefinir(body: { token: string; senha: string }) {
    if (!body.senha || body.senha.length < TAMANHO_MINIMO_DA_SENHA) {
      throw new ApiError(400, `A senha precisa ter pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres`)
    }
    const registro = await prisma.authToken.findUnique({
      where: { tokenHash: hashDoToken(body.token ?? "") },
      include: { user: { select: { id: true, email: true, schoolId: true } } },
    })
    if (!registro || registro.purpose !== "PASSWORD_RESET" || registro.usedAt || registro.expiresAt < new Date()) {
      throw new ApiError(400, "Este link venceu ou já foi usado. Peça um novo.")
    }
    const senha = await hash(body.senha, 10)
    await prisma.$transaction([
      prisma.user.update({ where: { id: registro.userId }, data: { password: senha, sessionVersion: { increment: 1 } } }),
      prisma.authToken.update({ where: { id: registro.id }, data: { usedAt: new Date() } }),
    ])
    return { email: registro.user.email, schoolId: registro.user.schoolId }
  },
}
