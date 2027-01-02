"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { signOut } from "next-auth/react"
import { ChevronDown, CircleUser, LogOut, School } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { apagarConversasDoAssistente } from "@/components/assistant/AssistenteDaEscola"
import { useNavegacao } from "@/components/navegacao/contexto"
import { AvatarDoUsuario } from "@/components/navegacao/AvatarDoUsuario"
import { rotuloDoPapel } from "@/components/navegacao/menus"

export function MenuDoPerfil() {
  const router = useRouter()
  const { usuario } = useNavegacao()
  const papel = rotuloDoPapel(usuario.papel)

  // Antes só mudava de página e a sessão continuava aberta para quem usasse o computador depois (item 26 do QA)
  const sair = async () => {
    apagarConversasDoAssistente()
    await signOut({ redirect: false })
    toast.success("Você saiu da sua conta")
    router.replace("/login")
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          aria-label={`Conta de ${usuario.nome}`}
          className="h-9 gap-2 rounded-full px-1 data-[state=open]:bg-accent lg:rounded-lg lg:pr-2"
        >
          <AvatarDoUsuario nome={usuario.nome} avatar={usuario.avatar} className="size-7" />
          <span className="hidden min-w-0 max-w-40 flex-col items-start text-left leading-tight lg:flex">
            <span className="w-full truncate text-sm font-medium">{usuario.nome}</span>
            <span className="text-xs font-normal text-muted-foreground">{papel}</span>
          </span>
          <ChevronDown className="hidden size-4 text-muted-foreground lg:block" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-72 rounded-lg">
        <DropdownMenuLabel className="flex items-center gap-3 p-2 font-normal">
          <AvatarDoUsuario nome={usuario.nome} avatar={usuario.avatar} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{usuario.nome}</p>
            {usuario.email && <p className="truncate text-xs text-muted-foreground">{usuario.email}</p>}
            <p className="mt-1 text-xs font-medium text-brand-700">{papel}</p>
          </div>
        </DropdownMenuLabel>
        {usuario.papel !== "ADMIN" && usuario.escola && (
          <p className="flex items-center gap-2 px-2 pb-2 text-xs text-muted-foreground">
            <School className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{usuario.escola}</span>
          </p>
        )}
        <DropdownMenuSeparator />
        {usuario.papel === "PARENT" && (
          <>
            <DropdownMenuItem asChild className="cursor-pointer">
              <Link href="/parents/conta">
                <CircleUser className="mr-2 size-4" aria-hidden="true" />
                Minha conta
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem
          onSelect={sair}
          className="cursor-pointer text-danger-600 focus:bg-danger-50 focus:text-danger-700"
        >
          <LogOut className="mr-2 size-4" aria-hidden="true" />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
