import { getToken } from "next-auth/jwt"
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

const roleRoutes: Record<string, string> = {
  ADMIN: "/admin",
  SECRETARY: "/secretary",
  TEACHER: "/teacher",
  PARENT: "/parents",
}

const protectedPrefixes = ["/admin", "/secretary", "/teacher", "/parents"]

// No Next 16 o antigo middleware.ts se chama proxy.ts e roda no runtime Node (item 23 do QA)
export async function proxy(req: NextRequest) {
  // Mesmo critério de src/lib/auth.ts para o nome do cookie (__Secure- em produção).
  // Sem isso, um build de produção servido por http (CI, teste local) perde a sessão.
  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
    secureCookie: process.env.NODE_ENV === "production",
  })
  const { pathname } = req.nextUrl

  const isProtected = protectedPrefixes.some((prefix) => pathname.startsWith(prefix))

  if (!isProtected) return NextResponse.next()

  // Não autenticado, ou sessão derrubada (senha nova, celular trocado pela escola) → login
  if (!token || token.invalida) {
    const loginUrl = new URL("/login", req.url)
    loginUrl.searchParams.set("callbackUrl", pathname)
    return NextResponse.redirect(loginUrl)
  }

  const userRole = token.role as string
  const allowedPrefix = roleRoutes[userRole]

  // Role errado → redireciona para a área correta
  if (allowedPrefix && !pathname.startsWith(allowedPrefix)) {
    return NextResponse.redirect(new URL(allowedPrefix, req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/admin/:path*", "/secretary/:path*", "/teacher/:path*", "/parents/:path*"],
}
