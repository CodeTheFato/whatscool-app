import { NOME_DO_PRODUTO } from "@/lib/marca"
import type { ReactNode } from "react"

// Cartão simples das telas de convite e senha
export function CartaoDeAcesso({ titulo, subtitulo, children }: { titulo: string; subtitulo?: ReactNode; children: ReactNode }) {
  return (
    <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl md:p-10">
      <p className="mb-6 text-lg font-bold text-primary">{NOME_DO_PRODUTO}</p>
      <h1 className="mb-2 text-2xl font-bold">{titulo}</h1>
      {subtitulo && <p className="mb-6 text-muted-foreground">{subtitulo}</p>}
      {children}
    </div>
  )
}
