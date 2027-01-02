// Estado vazio: quando uma lista ou tela ainda não tem nada para mostrar.
// Diz o que falta e, quando dá, oferece o próximo passo (criar, convidar, limpar a busca).
//
// <EstadoVazio
//   icone={Users}
//   titulo="Nenhum aluno cadastrado"
//   descricao="Cadastre os alunos um a um ou importe a planilha da escola."
//   acao={{ rotulo: "Adicionar aluno", href: "/secretary/students/novo", icone: Plus }}
// />
import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { Inbox } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface AcaoDoEstadoVazio {
  rotulo: string
  /** Leva para outra tela */
  href?: string
  /** Ou faz algo na própria tela (só em componente de cliente) */
  onClick?: () => void
  icone?: LucideIcon
}

interface EstadoVazioProps {
  titulo: string
  descricao?: React.ReactNode
  icone?: LucideIcon
  acao?: AcaoDoEstadoVazio
  acaoSecundaria?: AcaoDoEstadoVazio
  /** "marca": convite para começar (lista nova). "neutro": nada encontrado (busca, filtro, caixa zerada). */
  tom?: "marca" | "neutro"
  /** "compacto" para dentro de cartões e painéis laterais */
  tamanho?: "padrao" | "compacto"
  /** Com borda tracejada (padrão) ou sem, quando já está dentro de um cartão */
  comBorda?: boolean
  /** Nível do título para a estrutura da página (h2 numa tela vazia, h3 dentro de uma seção) */
  nivelDoTitulo?: 2 | 3 | 4
  className?: string
  children?: React.ReactNode
}

function BotaoDaAcao({ acao, principal }: { acao: AcaoDoEstadoVazio; principal: boolean }) {
  const Icone = acao.icone
  const conteudo = (
    <>
      {Icone && <Icone aria-hidden="true" />}
      {acao.rotulo}
    </>
  )
  const variante = principal ? "default" : "outline"
  if (acao.href) {
    return (
      <Button asChild variant={variante}>
        <Link href={acao.href}>{conteudo}</Link>
      </Button>
    )
  }
  return (
    <Button type="button" variant={variante} onClick={acao.onClick}>
      {conteudo}
    </Button>
  )
}

export function EstadoVazio({
  titulo,
  descricao,
  icone: Icone = Inbox,
  acao,
  acaoSecundaria,
  tom = "marca",
  tamanho = "padrao",
  comBorda = true,
  nivelDoTitulo = 3,
  className,
  children,
}: EstadoVazioProps) {
  const Titulo = `h${nivelDoTitulo}` as const
  const compacto = tamanho === "compacto"

  return (
    <div
      data-slot="estado-vazio"
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compacto ? "gap-1 px-4 py-8" : "gap-1.5 px-6 py-14",
        comBorda && "rounded-xl border border-dashed bg-card",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "flex items-center justify-center rounded-2xl",
          compacto ? "mb-2 size-10 ring-4" : "mb-3 size-14 ring-8",
          tom === "marca" ? "bg-brand-50 text-brand-600 ring-brand-50/50" : "bg-muted text-muted-foreground ring-muted/50",
        )}
      >
        <Icone className={compacto ? "size-5" : "size-6"} />
      </div>
      <Titulo className={cn("font-semibold text-foreground", compacto ? "text-sm" : "text-base")}>{titulo}</Titulo>
      {descricao && (
        <div className={cn("max-w-sm text-muted-foreground", compacto ? "text-xs" : "text-sm")}>{descricao}</div>
      )}
      {children}
      {(acao || acaoSecundaria) && (
        <div className={cn("flex flex-wrap items-center justify-center gap-2", compacto ? "mt-3" : "mt-5")}>
          {acao && <BotaoDaAcao acao={acao} principal />}
          {acaoSecundaria && <BotaoDaAcao acao={acaoSecundaria} principal={false} />}
        </div>
      )}
    </div>
  )
}
