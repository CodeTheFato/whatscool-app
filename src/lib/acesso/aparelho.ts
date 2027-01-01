import type { NextRequest, NextResponse } from "next/server"
import { gerarIdDeAparelho } from "./tokens"
import { COOKIE_DO_APARELHO } from "@/lib/services/acesso.service"

const UM_ANO_S = 400 * 24 * 60 * 60

// Cookie que marca o aparelho do responsável. Criado no primeiro pedido de código e lido na entrada.
export function aparelhoDaRequisicao(request: NextRequest): { valor: string; novo: boolean } {
  const atual = request.cookies.get(COOKIE_DO_APARELHO)?.value
  return atual ? { valor: atual, novo: false } : { valor: gerarIdDeAparelho(), novo: true }
}

export function gravarAparelho(response: NextResponse, aparelho: { valor: string; novo: boolean }) {
  if (!aparelho.novo) return response
  response.cookies.set(COOKIE_DO_APARELHO, aparelho.valor, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: UM_ANO_S,
  })
  return response
}
