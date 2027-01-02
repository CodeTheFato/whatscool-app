"use client"
import { NOME_DO_PRODUTO } from "@/lib/marca"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { signIn } from "next-auth/react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Mail, Lock, LogIn, CheckCircle2, ShieldCheck, Zap, FlaskConical, Loader2, School } from "lucide-react"
import { toast } from "sonner"
import { AuthBrandingPanel } from "@/components/auth/AuthBrandingPanel"
import { EntradaPorCodigo } from "@/components/auth/EntradaPorCodigo"
import { destinoDepoisDoLogin } from "@/components/auth/destino"
import type { ContaDeDemonstracao } from "@/config/demo-accounts"

const BRANDING_FEATURES = [
  { icon: Zap, title: "Sem senha para os pais", description: "Código pelo WhatsApp" },
  { icon: ShieldCheck, title: "Só quem a escola convidou", description: "Nada de cadastro aberto" },
  { icon: CheckCircle2, title: "Tudo num lugar só", description: "Avisos, lições e eventos" },
]

// Prefixo do erro que pede a escolha de escola (src/lib/auth.ts)
const PREFIXO_ESCOLAS = "ESCOLAS:"

interface Escola {
  id: string
  nome: string
}

const GRUPOS_DEMO: ContaDeDemonstracao["grupo"][] = ["Plataforma e escola", "Professores", "Responsáveis"]

interface LoginFormProps {
  /** Só chega preenchida em desenvolvimento ou com DEMO_LOGIN=true (veja src/config/demo-accounts.ts) */
  contasDemo?: ContaDeDemonstracao[] | null
}

export function LoginForm({ contasDemo }: LoginFormProps) {
  const router = useRouter()
  // Link aberto sem login (o post do WhatsApp): depois de entrar, a pessoa volta para ele
  const callbackUrl = useSearchParams().get("callbackUrl")
  const [isLoading, setIsLoading] = useState(false)
  const [contaEntrando, setContaEntrando] = useState<string | null>(null)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  // Mesmo e-mail em mais de uma escola: a pessoa escolhe depois de acertar a senha
  const [escolas, setEscolas] = useState<Escola[] | null>(null)
  // Lida da lista, e não escrita aqui: assim nenhuma senha vai no JavaScript de um build de produção
  const senhaDaEscola = contasDemo?.find((conta) => conta.grupo !== "Plataforma e escola")?.senha

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    await entrar(email, password)
  }

  const entrarNaEscola = async (escola: Escola) => {
    await entrar(email, password, escola.id)
  }

  const entrarComConta = async (conta: ContaDeDemonstracao) => {
    setContaEntrando(conta.email)
    const entrou = await entrar(conta.email, conta.senha)
    if (!entrou) setContaEntrando(null)
  }

  const entrar = async (emailDoLogin: string, senhaDoLogin: string, schoolId?: string): Promise<boolean> => {
    setIsLoading(true)

    try {
      const result = await signIn("credentials", {
        email: emailDoLogin,
        password: senhaDoLogin,
        schoolId: schoolId ?? "",
        redirect: false,
      })

      if (result?.error) {
        setIsLoading(false)
        if (result.error.startsWith(PREFIXO_ESCOLAS)) {
          setEscolas(JSON.parse(result.error.slice(PREFIXO_ESCOLAS.length)) as Escola[])
          return false
        }
        toast.error(result.error === "CredentialsSignin" ? "Email ou senha incorretos" : result.error)
        return false
      }

      const response = await fetch("/api/auth/session")
      const session = await response.json()

      if (session?.user?.role) {
        const roleRoutes: Record<string, string> = {
          ADMIN: "/admin",
          SECRETARY: "/secretary",
          TEACHER: "/teacher",
          PARENT: "/parents",
          STUDENT: "/student",
        }

        const redirectPath = destinoDepoisDoLogin(roleRoutes[session.user.role] || "/secretary", callbackUrl)
        toast.success("Login realizado com sucesso!")
        router.push(redirectPath)
        router.refresh()
      }
      return true
    } catch {
      toast.error("Erro ao fazer login. Tente novamente.")
      setIsLoading(false)
      return false
    }
  }

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      <div className="grid md:grid-cols-2 gap-0 overflow-hidden rounded-2xl shadow-2xl bg-white">
        <AuthBrandingPanel
          title="Gestão Escolar Moderna"
          subtitle="Conecte toda a comunidade escolar em uma única plataforma. Simples, segura e eficiente."
          features={BRANDING_FEATURES}
        />

        <div className="p-8 md:p-12 flex flex-col justify-center">
          <div className="text-center mb-6">
            <h1 className="text-3xl font-bold mb-2">Entrar no {NOME_DO_PRODUTO}</h1>
            <p className="text-muted-foreground">Escolha como você usa a plataforma</p>
          </div>

          <Tabs defaultValue="escola" className="gap-5">
            <TabsList className="grid w-full grid-cols-2 h-10">
              <TabsTrigger value="escola">Sou da escola</TabsTrigger>
              <TabsTrigger value="responsavel">Sou responsável</TabsTrigger>
            </TabsList>

            <TabsContent value="escola">
              {escolas ? (
                <div className="space-y-3">
                  <p className="text-sm font-medium">Você tem conta em mais de uma escola. Qual quer abrir?</p>
                  {escolas.map((escola) => (
                    <button
                      key={escola.id}
                      type="button"
                      disabled={isLoading}
                      onClick={() => entrarNaEscola(escola)}
                      className="flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition hover:border-primary hover:bg-primary/5 disabled:opacity-60"
                    >
                      <School className="h-5 w-5 text-primary" />
                      <span className="font-medium">{escola.nome}</span>
                    </button>
                  ))}
                  <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={() => setEscolas(null)}>
                    Voltar
                  </button>
                </div>
              ) : (
                <form onSubmit={handleLogin} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-sm font-medium">E-mail</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="seu@email.com"
                        className="pl-10 h-11"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-sm font-medium">Senha</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                      <Input
                        id="password"
                        type="password"
                        autoComplete="current-password"
                        placeholder="••••••••"
                        className="pl-10 h-11"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end">
                    <Link href="/esqueci-a-senha" className="text-sm text-primary hover:underline">
                      Esqueceu a senha?
                    </Link>
                  </div>

                  <Button type="submit" className="w-full h-11 text-base" disabled={isLoading}>
                    {isLoading ? "Entrando..." : (
                      <>
                        Entrar
                        <LogIn className="w-4 h-4 ml-2" />
                      </>
                    )}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    Primeiro acesso? Use o link do convite que chegou no seu e-mail.
                  </p>
                </form>
              )}
            </TabsContent>

            <TabsContent value="responsavel">
              <EntradaPorCodigo destinoAposEntrar={destinoDepoisDoLogin("/parents", callbackUrl)} />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {contasDemo && contasDemo.length > 0 && (
        <section
          aria-labelledby="titulo-contas-demo"
          className="rounded-2xl border-2 border-dashed border-warning-300 bg-warning-50/80 p-6"
        >
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <FlaskConical className="h-5 w-5 text-warning-700" />
            <h2 id="titulo-contas-demo" className="text-lg font-semibold text-warning-950">
              Contas de demonstração
            </h2>
            <span className="rounded-full bg-warning-200 px-2 py-0.5 text-xs font-medium text-warning-900">
              só para testes
            </span>
          </div>
          <p className="mb-5 text-sm text-warning-900">
            Um clique entra com a conta. Elas vêm dos seeds (<code>yarn db:seed</code> e <code>yarn db:seed:demo</code>)
            {senhaDaEscola && (
              <>
                ; as contas da escola usam a senha <code>{senhaDaEscola}</code>
              </>
            )}
            .
          </p>
          <div className="grid gap-5 md:grid-cols-3">
            {GRUPOS_DEMO.map((grupo) => (
              <div key={grupo} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-warning-800">{grupo}</h3>
                {contasDemo
                  .filter((conta) => conta.grupo === grupo)
                  .map((conta) => (
                    <button
                      key={conta.email}
                      type="button"
                      onClick={() => entrarComConta(conta)}
                      disabled={isLoading}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-warning-200 bg-white px-3 py-2 text-left transition hover:border-warning-400 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{conta.nome}</span>
                        <span className="block text-xs leading-snug text-muted-foreground">
                          {conta.papel} · {conta.detalhe}
                        </span>
                      </span>
                      {contaEntrando === conta.email ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-warning-700" />
                      ) : (
                        <LogIn className="h-4 w-4 shrink-0 text-warning-700" />
                      )}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
