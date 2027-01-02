"use client"

import { usePathname } from "next/navigation"
import { ChevronRight } from "lucide-react"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import AssistenteDaEscola from "@/components/assistant/AssistenteDaEscola"
import { useNavegacao } from "@/components/navegacao/contexto"
import { MarcaDoProduto } from "@/components/navegacao/MarcaDoProduto"
import { CAIXA_DE_ENTRADA, INICIO_DO_PAPEL, MENU_LATERAL, temBarraInferior, type Papel } from "@/components/navegacao/menus"
import { hrefAtivo, telaDeDentro } from "@/components/navegacao/rotas"
import { MenuDoPerfil } from "./MenuDoPerfil"
import { SinoDeNotificacoes } from "./SinoDeNotificacoes"

// Primeira fase do assistente de IA: só a equipe da escola
const PAPEIS_COM_ASSISTENTE: Papel[] = ["SECRETARY", "TEACHER"]

// Onde a pessoa está: escola › seção do menu › tela de dentro. Só texto: os links ficam no menu e na página.
function ContextoDaPagina({ papel, escola }: { papel: Papel; escola: string | null }) {
  const pathname = usePathname()
  const itens = MENU_LATERAL[papel].flatMap((grupo) => grupo.itens)
  const hrefDaSecao = hrefAtivo(
    pathname,
    itens.map((item) => item.href),
    INICIO_DO_PAPEL[papel],
  )
  const secao = itens.find((item) => item.href === hrefDaSecao)
  const dentro = secao ? telaDeDentro(pathname, secao.href) : null
  const origem = papel === "ADMIN" ? "Plataforma" : escola

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
      {origem && (
        <span className="hidden min-w-0 items-center gap-1.5 text-muted-foreground md:flex">
          <span className="max-w-64 truncate">{origem}</span>
          {secao && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />}
        </span>
      )}
      {secao && (
        <span className={cn("flex min-w-0 items-center gap-1.5", dentro ? "text-muted-foreground" : "font-medium")}>
          <span className="truncate">{secao.titulo}</span>
          {dentro && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />}
        </span>
      )}
      {dentro && <span className="truncate font-medium">{dentro}</span>}
    </div>
  )
}

export default function Header() {
  const { usuario } = useNavegacao()
  const comBarraInferior = temBarraInferior(usuario.papel)
  const caixaDeEntrada = CAIXA_DE_ENTRADA[usuario.papel]

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/75 md:px-4">
      {/* Responsável e professor navegam pela barra inferior no celular: o botão do menu só aparece no computador */}
      <SidebarTrigger className={cn("-ml-1 text-muted-foreground hover:text-foreground", comBarraInferior && "hidden md:inline-flex")} />
      <Separator orientation="vertical" className="mr-1 hidden h-5! md:block" />
      {comBarraInferior && <MarcaDoProduto className="size-7 rounded-md text-xs md:hidden" />}

      <ContextoDaPagina papel={usuario.papel} escola={usuario.escola} />

      <div className="ml-auto flex shrink-0 items-center gap-1">
        {PAPEIS_COM_ASSISTENTE.includes(usuario.papel) && <AssistenteDaEscola role={usuario.papel} userId={usuario.id} />}
        {caixaDeEntrada && <SinoDeNotificacoes destino={caixaDeEntrada} />}
        <Separator orientation="vertical" className="mx-1 hidden h-5! sm:block" />
        <MenuDoPerfil />
      </div>
    </header>
  )
}
