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
          <main className="flex-1 p-6">
            {children}
          </main>
        </SidebarInset>
      </ChatWidgetShell>
    </SidebarProvider>
  )
}
