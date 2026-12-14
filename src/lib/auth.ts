import { NextAuthOptions, type Session } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { normalizarEmail } from "@/lib/acesso/destino"
import { exigirDentroDoLimite, ipDaRequisicao, limparTentativas, registrarTentativa, MINUTO } from "@/lib/acesso/limite"
import { AcessoService, COOKIE_DO_APARELHO } from "@/lib/services/acesso.service"

// Entrada (docs/domain/acesso.md):
// - equipe: e-mail e senha (provedor "credentials");
// - responsável: celular ou e-mail e um código, sem senha (provedor "codigo", que conclui o ticket do AcessoService).
// A sessão é um JWT; a cada leitura ela confere no banco se a conta segue ativa e se a senha ou o
// celular não mudaram (sessionVersion). A equipe fica 30 dias logada; o responsável, 90.

const DIA = 24 * 60 * 60
const SESSAO_DA_EQUIPE_S = 30 * DIA
const SESSAO_DO_RESPONSAVEL_S = 90 * DIA

// Erro que o formulário de entrada lê para mostrar a escolha de escola
export const PREFIXO_ESCOLAS = "ESCOLAS:"

function lerCookie(cabecalho: string | string[] | undefined, nome: string): string | null {
  const texto = Array.isArray(cabecalho) ? cabecalho.join(";") : cabecalho
  if (!texto) return null
  for (const parte of texto.split(";")) {
    const [chave, ...valor] = parte.trim().split("=")
    if (chave === nome) return decodeURIComponent(valor.join("="))
  }
  return null
}

function usuarioDaSessao(user: {
  id: string
  email: string | null
  name: string
  role: string
  schoolId: string
  school: { name: string }
  avatar: string | null
  sessionVersion: number
}) {
  return {
    id: user.id,
    email: user.email ?? "",
    name: user.name,
    role: user.role,
    schoolId: user.schoolId,
    schoolName: user.school.name,
    avatar: user.avatar,
    sessionVersion: user.sessionVersion,
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        schoolId: { label: "Escola", type: "text" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email e senha são obrigatórios")
        }
        const email = normalizarEmail(credentials.email)
        const ip = ipDaRequisicao(req?.headers)
        const errou = new Error("Email ou senha incorretos")

        await exigirDentroDoLimite([
          { chave: `entrar:${email}`, maximo: 10, janelaMs: 15 * MINUTO },
          { chave: `entrar-ip:${ip}`, maximo: 50, janelaMs: 15 * MINUTO },
        ]).catch(() => {
          throw new Error("Muitas tentativas. Espere 15 minutos e tente de novo.")
        })

        // O mesmo e-mail pode ter conta em mais de uma escola
        const contas = await prisma.user.findMany({
          where: { email: { equals: email, mode: "insensitive" }, isActive: true, NOT: { password: "" } },
          include: { school: { select: { name: true } } },
          orderBy: { lastLoginAt: { sort: "desc", nulls: "last" } },
        })
        const certas = []
        for (const conta of contas) {
          if (await bcrypt.compare(credentials.password, conta.password)) certas.push(conta)
        }
        if (certas.length === 0) {
          await registrarTentativa(`entrar:${email}`, `entrar-ip:${ip}`)
          throw errou
        }

        const escolhida = credentials.schoolId ? certas.find((c) => c.schoolId === credentials.schoolId) : certas.length === 1 ? certas[0] : null
        if (!escolhida) {
          throw new Error(PREFIXO_ESCOLAS + JSON.stringify(certas.map((c) => ({ id: c.schoolId, nome: c.school.name }))))
        }

        await limparTentativas(`entrar:${email}`)
        await prisma.user.update({ where: { id: escolhida.id }, data: { lastLoginAt: new Date() } })
        return usuarioDaSessao(escolhida)
      },
    }),
    CredentialsProvider({
      id: "codigo",
      name: "codigo",
      credentials: {
        ticket: { label: "Ticket", type: "text" },
        userId: { label: "Conta", type: "text" },
        nascimento: { label: "Nascimento", type: "text" },
        aceitouTermos: { label: "Termos", type: "text" },
      },
      async authorize(credentials, req) {
        if (!credentials?.ticket || !credentials?.userId) throw new Error("A confirmação venceu. Peça um código novo.")
        const aparelho = lerCookie(req?.headers?.cookie, COOKIE_DO_APARELHO)
        const usuario = await AcessoService.concluirEntrada(
          {
            ticket: credentials.ticket,
            userId: credentials.userId,
            nascimento: credentials.nascimento || undefined,
            aceitouTermos: credentials.aceitouTermos === "true",
          },
          aparelho,
        )
        return usuarioDaSessao(usuario)
      },
    }),
  ],
  session: {
    strategy: "jwt",
    // O maior prazo; a equipe é limitada a 30 dias no callback jwt
    maxAge: SESSAO_DO_RESPONSAVEL_S,
  },
  pages: {
    signIn: "/login",
  },
  cookies: {
    sessionToken: {
      name: `${process.env.NODE_ENV === "production" ? "__Secure-" : ""}next-auth.session-token`,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.role = user.role
        token.schoolId = user.schoolId
        token.schoolName = user.schoolName
        token.avatar = user.avatar
        token.sessionVersion = user.sessionVersion
        token.loginAt = Math.floor(Date.now() / 1000)
        delete token.invalida
        return token
      }
      if (!token.id || token.invalida) return token

      // A conta segue ativa e a senha ou o celular não mudaram desde o login?
      const conta = await prisma.user.findUnique({
        where: { id: token.id },
        select: { isActive: true, sessionVersion: true, role: true },
      })
      const versaoDoToken = token.sessionVersion ?? 0
      const idade = token.loginAt ? Math.floor(Date.now() / 1000) - token.loginAt : 0
      const prazo = conta?.role === "PARENT" ? SESSAO_DO_RESPONSAVEL_S : SESSAO_DA_EQUIPE_S
      if (!conta || !conta.isActive || conta.sessionVersion !== versaoDoToken || idade > prazo) {
        token.invalida = true
      }
      return token
    },
    async session({ session, token }) {
      // Sessão derrubada: sem usuário, as páginas e as APIs tratam como não logado
      if (token.invalida || !token.id) {
        return { expires: session.expires } as unknown as Session
      }
      if (session.user) {
        session.user.id = token.id as string
        session.user.role = token.role as string
        session.user.schoolId = token.schoolId as string
        session.user.schoolName = token.schoolName as string
        session.user.avatar = token.avatar as string | null
      }
      return session
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
  useSecureCookies: process.env.NODE_ENV === "production",
  debug: process.env.NODE_ENV === "development",
}

// Validar configuração
if (!process.env.NEXTAUTH_SECRET) {
  throw new Error("NEXTAUTH_SECRET não está definido nas variáveis de ambiente")
}
