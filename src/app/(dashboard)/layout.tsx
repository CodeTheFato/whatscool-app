import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { cn } from "@/lib/utils"
import AppSidebar from "@/components/layouts/Sidebar"
import Header from "@/components/layouts/Header"
import BarraInferior from "@/components/layouts/BarraInferior"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { SIDEBAR_COOKIE_NAME } from "@/components/ui/sidebar-estado"
import ChatWidgetShell from "@/components/chat-widget/ChatWidgetShell"
import { ProvedorDaNavegacao, type UsuarioDaNavegacao } from "@/components/navegacao/contexto"
import { ehPapel, temBarraInferior } from "@/components/navegacao/menus"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // A sessão é lida aqui para o menu e o cabeçalho já virem prontos do servidor, sem esqueleto nem piscar
  const [session, cookieStore] = await Promise.all([getServerSession(authOptions), cookies()])
  const papel = session?.user?.role
  if (!session?.user || !ehPapel(papel)) redirect("/login")

  const usuario: UsuarioDaNavegacao = {
    id: session.user.id,
    nome: session.user.name,
    email: session.user.email || null,
    papel,
    escola: session.user.schoolName || null,
    avatar: session.user.avatar ?? null,
  }
  // Recolhido ou aberto como a pessoa deixou (o menu grava o cookie ao mudar)
  const menuAberto = cookieStore.get(SIDEBAR_COOKIE_NAME)?.value !== "false"
  const comBarraInferior = temBarraInferior(papel)

  return (
    <ProvedorDaNavegacao usuario={usuario}>
      <SidebarProvider defaultOpen={menuAberto}>
        <a
          href="#conteudo"
          className="sr-only rounded-md bg-background px-3 py-2 text-sm font-medium shadow-lg ring-2 ring-ring focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60]"
        >
          Pular para o conteúdo
        </a>
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <Header />
          <ChatWidgetShell>
            <main
              id="conteudo"
              tabIndex={-1}
              className={cn(
                "flex-1 p-4 outline-none md:p-6",
                // pb-24: a bolha do chat fica fixa no canto e cobria o fim do último card (item 20 do QA).
                // Com a barra inferior do celular, a bolha sobe para cima dela: o espaço no pé cresce junto.
                comBarraInferior ? "pb-44 md:pb-24" : "pb-24",
              )}
            >
              {children}
            </main>
          </ChatWidgetShell>
        </SidebarInset>
        <BarraInferior />
      </SidebarProvider>
    </ProvedorDaNavegacao>
  )
}
