"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import { NOME_DO_PRODUTO } from "@/lib/marca"
import { cn } from "@/lib/utils"
import { useNavegacao } from "@/components/navegacao/contexto"
import { MarcaDoProduto } from "@/components/navegacao/MarcaDoProduto"
import {
  DESCRICAO_DO_CONTADOR,
  INICIO_DO_PAPEL,
  MENU_LATERAL,
  TOM_DO_CONTADOR,
  rotuloDoPapel,
  type ItemDoMenu,
} from "@/components/navegacao/menus"
import { hrefAtivo, numeroDoContador } from "@/components/navegacao/rotas"

// Item do menu: ícone e nome; ativo com a cor da marca. Recolhido, vira um botão de 2.5rem centralizado
// no trilho de 3.5rem (SIDEBAR_WIDTH_ICON), com o nome no tooltip.
const ESTILO_DO_ITEM = cn(
  "relative h-9 gap-3 rounded-lg px-2.5 text-sm text-sidebar-foreground/80 transition-colors",
  "[&>svg]:size-[18px] [&>svg]:text-muted-foreground hover:[&>svg]:text-sidebar-accent-foreground",
  "focus-visible:ring-2 focus-visible:ring-sidebar-ring",
  "data-[active=true]:bg-brand-50 data-[active=true]:font-medium data-[active=true]:text-brand-700",
  "data-[active=true]:hover:bg-brand-100 data-[active=true]:hover:text-brand-800 data-[active=true]:[&>svg]:text-brand-600",
  "group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:p-[11px]!",
)

function ItemDoMenuLateral({
  item,
  ativo,
  total,
  aoNavegar,
}: {
  item: ItemDoMenu
  ativo: boolean
  total: number
  aoNavegar?: () => void
}) {
  const Icone = item.icone
  const descricao = item.contador && total > 0 ? DESCRICAO_DO_CONTADOR[item.contador](total) : null

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={ativo}
        tooltip={descricao ? `${item.titulo} · ${descricao}` : item.titulo}
        className={ESTILO_DO_ITEM}
      >
        <Link
          href={item.href}
          aria-current={ativo ? "page" : undefined}
          // Com contador, o nome acessível diz o número por extenso ("Comunicação, 3 não lidas"); o número visível é decorativo
          aria-label={descricao ? `${item.titulo}, ${descricao}` : undefined}
          onClick={aoNavegar}
        >
          <Icone aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{item.titulo}</span>
          {descricao && item.contador && (
            <>
              <span
                aria-hidden="true"
                data-contador={item.contador}
                className={cn(
                  "ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                  "group-data-[collapsible=icon]:hidden",
                  TOM_DO_CONTADOR[item.contador],
                )}
              >
                {numeroDoContador(total)}
              </span>
              {/* Recolhido, o número não cabe: fica um ponto sobre o ícone */}
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 hidden size-2 rounded-full bg-brand ring-2 ring-sidebar group-data-[collapsible=icon]:block"
              />
            </>
          )}
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export default function AppSidebar() {
  const pathname = usePathname()
  const { usuario, contadores } = useNavegacao()
  const { isMobile, setOpenMobile } = useSidebar()

  const grupos = MENU_LATERAL[usuario.papel]
  const ativo = hrefAtivo(
    pathname,
    grupos.flatMap((grupo) => grupo.itens.map((item) => item.href)),
    INICIO_DO_PAPEL[usuario.papel],
  )
  const subtitulo = usuario.papel === "ADMIN" || !usuario.escola ? rotuloDoPapel(usuario.papel) : usuario.escola
  // No celular o menu é uma gaveta: fecha ao escolher uma tela
  const aoNavegar = isMobile ? () => setOpenMobile(false) : undefined

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-2 py-0">
        <Link
          href={INICIO_DO_PAPEL[usuario.papel]}
          onClick={aoNavegar}
          aria-label={`${NOME_DO_PRODUTO}: tela inicial`}
          className="flex h-10 items-center gap-2.5 rounded-lg p-1 outline-none ring-sidebar-ring transition-colors hover:bg-sidebar-accent focus-visible:ring-2"
        >
          <MarcaDoProduto />
          <span className="grid min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm font-semibold">{NOME_DO_PRODUTO}</span>
            <span className="truncate text-xs text-muted-foreground">{subtitulo}</span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label="Menu principal" className="flex flex-col py-1">
          {grupos.map((grupo) => (
            <SidebarGroup key={grupo.titulo} className="py-1.5">
              {/* Recolhido, o título some para cima (-mt) e não pode interceptar o clique no último item do grupo anterior */}
              <SidebarGroupLabel className="h-7 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:-mt-7">
                {grupo.titulo}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {grupo.itens.map((item) => (
                    <ItemDoMenuLateral
                      key={item.href}
                      item={item}
                      ativo={item.href === ativo}
                      total={item.contador ? (contadores?.[item.contador] ?? 0) : 0}
                      aoNavegar={aoNavegar}
                    />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  )
}
