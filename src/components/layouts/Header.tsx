"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Bell, LogOut, School } from "lucide-react"
import { toast } from "sonner"
import { dbRoleToAppRole, roleLabels } from "@/config/sidebar-menus"
import AssistenteDaEscola, { apagarConversasDoAssistente } from "@/components/assistant/AssistenteDaEscola"

// Primeira fase do assistente de IA: só a equipe da escola
const PAPEIS_COM_ASSISTENTE = ["SECRETARY", "TEACHER"]

// Onde cada papel lê as mensagens e os comunicados
const caixaDeEntrada: Record<string, string> = {
  SECRETARY: "/secretary/communication",
  TEACHER: "/teacher/communication",
  PARENT: "/parents/messages",
}

// Sino com o total real de não lidos (item 9 do QA): conversas, comunicados e, para o responsável, lições e eventos.
function SinoDeNotificacoes({ role }: { role: string }) {
  const pathname = usePathname()
  const [total, setTotal] = useState(0)

  useEffect(() => {
    let ativo = true
    fetch("/api/chat/conversations/badges")
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dados) => {
        if (!ativo || !dados) return
        setTotal((dados.chatUnreadCount ?? 0) + (dados.announcementUnreadCount ?? 0) + (dados.activityUnreadCount ?? 0))
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [pathname])

  const destino = caixaDeEntrada[role]
  if (!destino) return null
  const rotulo = total > 0 ? `Notificações: ${total} não lidas` : "Notificações: nada novo"

  return (
    <Button variant="ghost" size="icon" className="relative" asChild>
      <Link href={destino} aria-label={rotulo} title={rotulo}>
        <Bell className="h-5 w-5" />
        {total > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-xs text-white flex items-center justify-center">
            {total > 99 ? "99+" : total}
          </span>
        )}
      </Link>
    </Button>
  )
}

export default function Header() {
  const router = useRouter()
  const { data: session, status } = useSession()

  const isLoading = status === "loading"
  const appRole = session?.user?.role ? dbRoleToAppRole[session.user.role] : undefined
  const roleLabel = appRole ? roleLabels[appRole] : "Usuário"

  const isAdmin = session?.user?.role === "ADMIN"

  // Antes só mudava de página e a sessão continuava aberta para quem usasse o computador depois.
  const handleLogout = async () => {
    apagarConversasDoAssistente()
    await signOut({ redirect: false })
    toast.success("Você saiu da sua conta")
    router.replace("/login")
  }

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b bg-white px-4 sticky top-0 z-10">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 h-4" />

      <div className="flex flex-1 items-center justify-between">
        {/* School Info */}
        {isLoading ? (
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded" />
            <div className="hidden md:flex flex-col gap-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ) : !isAdmin && session?.user?.schoolName ? (
          <div className="flex items-center gap-2">
            <School className="h-5 w-5 text-primary" />
            <div className="hidden md:block">
              <p className="text-sm font-semibold">{session.user.schoolName}</p>
              <p className="text-xs text-muted-foreground">{roleLabel}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold">{roleLabel}</p>
          </div>
        )}

        {/* Right Side - User Menu */}
        <div className="flex items-center gap-3">
          {session?.user?.role && PAPEIS_COM_ASSISTENTE.includes(session.user.role) && (
            <AssistenteDaEscola role={session.user.role} userId={session.user.id} />
          )}

          {/* Notifications */}
          {session?.user?.role && caixaDeEntrada[session.user.role] && (
            <>
              <SinoDeNotificacoes role={session.user.role} />
              <Separator orientation="vertical" className="h-6" />
            </>
          )}

          {/* User Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              {isLoading ? (
                <Button variant="ghost" className="relative h-10 gap-2 px-2">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div className="hidden md:flex flex-col gap-1">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                </Button>
              ) : (
                <Button variant="ghost" className="relative h-10 gap-2 px-2">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={session?.user?.avatar || ""} alt={session?.user?.name || ""} />
                    <AvatarFallback className="bg-primary text-white">
                      {session?.user?.name?.split(" ").map(n => n[0]).join("") || "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="hidden md:flex flex-col items-start">
                    <span className="text-sm font-medium">{session?.user?.name}</span>
                    <span className="text-xs text-muted-foreground">{session?.user?.email}</span>
                  </div>
                </Button>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none">{session?.user?.name}</p>
                  <p className="text-xs leading-none text-muted-foreground">
                    {session?.user?.email}
                  </p>
                  <Badge variant="secondary" className="w-fit mt-1">
                    {roleLabel}
                  </Badge>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleLogout}
                className="text-red-600 focus:text-red-600 focus:bg-red-50"
              >
                <LogOut className="mr-2 h-4 w-4" />
                <span>Sair</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
