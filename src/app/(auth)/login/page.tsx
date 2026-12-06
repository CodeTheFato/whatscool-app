import { LoginForm } from "@/components/auth/LoginForm"
import { contasDeDemonstracao } from "@/config/demo-accounts"

// Lê DEMO_LOGIN a cada acesso, e não só no build
export const dynamic = "force-dynamic"

export default function LoginPage() {
  return <LoginForm contasDemo={contasDeDemonstracao()} />
}
