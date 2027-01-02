import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { iniciais } from "./rotas"

// Foto da pessoa, ou as iniciais na cor da marca quando não há foto
export function AvatarDoUsuario({ nome, avatar, className }: { nome: string; avatar: string | null; className?: string }) {
  return (
    <Avatar className={cn("size-8", className)}>
      {avatar && <AvatarImage src={avatar} alt="" />}
      <AvatarFallback className="bg-brand-100 text-xs font-semibold text-brand-700">{iniciais(nome)}</AvatarFallback>
    </Avatar>
  )
}
