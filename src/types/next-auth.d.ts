import "next-auth"
import "next-auth/jwt"

declare module "next-auth" {
  interface User {
    id: string
    email: string
    name: string
    role: string
    schoolId: string
    schoolName: string
    avatar: string | null
    sessionVersion: number
  }

  interface Session {
    user: {
      id: string
      email: string
      name: string
      role: string
      schoolId: string
      schoolName: string
      avatar: string | null
    }
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string
    role: string
    schoolId: string
    schoolName: string
    avatar: string | null
    // Valor de users.session_version no login; se o banco mudar, a sessão cai (src/lib/auth.ts)
    sessionVersion?: number
    // Segundos desde 1970 no momento do login
    loginAt?: number
    invalida?: boolean
  }
}
