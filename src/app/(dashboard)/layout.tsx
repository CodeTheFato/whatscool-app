import AppSidebar from "@/components/layouts/Sidebar"
import Header from "@/components/layouts/Header"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import ChatWidgetShell from "@/components/chat-widget/ChatWidgetShell"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <SidebarProvider>
      <ChatWidgetShell>
        <AppSidebar />
        <SidebarInset>
          <Header />
          {/* pb-24: a bolha do chat fica fixa no canto e cobria o fim do último card (item 20 do QA) */}
          <main className="flex-1 p-6 pb-24">
            {children}
          </main>
        </SidebarInset>
      </ChatWidgetShell>
    </SidebarProvider>
  )
}
