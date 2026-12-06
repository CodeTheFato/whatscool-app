"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { signIn } from "next-auth/react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Mail, Lock, LogIn, CheckCircle2, ShieldCheck, Zap, FlaskConical, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { AuthBrandingPanel } from "@/components/auth/AuthBrandingPanel"
import type { ContaDeDemonstracao } from "@/config/demo-accounts"

const BRANDING_FEATURES = [
  { icon: Zap, title: "Acesso Instantâneo", description: "Entre em segundos" },
  { icon: ShieldCheck, title: "100% Seguro", description: "Dados criptografados" },
  { icon: CheckCircle2, title: "Suporte 24/7", description: "Sempre disponível" },
]

const GRUPOS_DEMO: ContaDeDemonstracao["grupo"][] = ["Plataforma e escola", "Professores", "Responsáveis"]

interface LoginFormProps {
  /** Só chega preenchida em desenvolvimento ou com DEMO_LOGIN=true (veja src/config/demo-accounts.ts) */
  contasDemo?: ContaDeDemonstracao[] | null
}

export function LoginForm({ contasDemo }: LoginFormProps) {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [contaEntrando, setContaEntrando] = useState<string | null>(null)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  // Lida da lista, e não escrita aqui: assim nenhuma senha vai no JavaScript de um build de produção
  const senhaDaEscola = contasDemo?.find((conta) => conta.grupo !== "Plataforma e escola")?.senha

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    await entrar(email, password)
  }

  const entrarComConta = async (conta: ContaDeDemonstracao) => {
    setContaEntrando(conta.email)
    const entrou = await entrar(conta.email, conta.senha)
    if (!entrou) setContaEntrando(null)
  }

  const entrar = async (emailDoLogin: string, senhaDoLogin: string): Promise<boolean> => {
    setIsLoading(true)

    try {
      const result = await signIn("credentials", {
        email: emailDoLogin,
        password: senhaDoLogin,
        redirect: false,
      })

      if (result?.error) {
        toast.error("Email ou senha incorretos")
        setIsLoading(false)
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

        const redirectPath = roleRoutes[session.user.role] || "/secretary"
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
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-2">Bem-vindo de volta!</h1>
            <p className="text-muted-foreground">
              Entre com suas credenciais para continuar
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-medium">E-mail</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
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
                  placeholder="••••••••"
                  className="pl-10 h-11"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-end">
              <Link href="/forgot-password" className="text-sm text-primary hover:underline">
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
          </form>

          <div className="relative my-6">
            <Separator />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-2 text-xs text-muted-foreground">
              OU
            </span>
          </div>

          <div className="space-y-3">
            <Link href="/activate" className="block">
              <Button variant="outline" className="w-full h-11">
                Ativar Convite
              </Button>
            </Link>

            <p className="text-center text-sm text-muted-foreground">
              Recebeu um convite?{" "}
              <Link href="/activate" className="text-primary font-medium hover:underline">
                Clique aqui para ativar
              </Link>
            </p>
          </div>
        </div>
      </div>

      {contasDemo && contasDemo.length > 0 && (
        <section
          aria-labelledby="titulo-contas-demo"
          className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/80 p-6"
        >
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <FlaskConical className="h-5 w-5 text-amber-700" />
            <h2 id="titulo-contas-demo" className="text-lg font-semibold text-amber-950">
              Contas de demonstração
            </h2>
            <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-medium text-amber-900">
              só para testes
            </span>
          </div>
          <p className="mb-5 text-sm text-amber-900">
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
                <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-800">{grupo}</h3>
                {contasDemo
                  .filter((conta) => conta.grupo === grupo)
                  .map((conta) => (
                    <button
                      key={conta.email}
                      type="button"
                      onClick={() => entrarComConta(conta)}
                      disabled={isLoading}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-3 py-2 text-left transition hover:border-amber-400 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{conta.nome}</span>
                        <span className="block text-xs leading-snug text-muted-foreground">
                          {conta.papel} · {conta.detalhe}
                        </span>
                      </span>
                      {contaEntrando === conta.email ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-700" />
                      ) : (
                        <LogIn className="h-4 w-4 shrink-0 text-amber-700" />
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
