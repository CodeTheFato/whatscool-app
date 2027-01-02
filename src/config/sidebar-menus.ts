export type UserRole = 'admin' | 'secretary' | 'teacher' | 'parents'

// Os menus de cada papel ficam em src/components/navegacao/menus.ts (menu lateral e barra inferior do celular).

/**
 * Mapeia o role do banco (enum UserRole do Prisma) para o role da aplicação.
 * O banco usa "PARENT" (singular), as rotas usam "parents" (plural).
 */
export const dbRoleToAppRole: Record<string, UserRole> = {
  ADMIN: 'admin',
  SECRETARY: 'secretary',
  TEACHER: 'teacher',
  PARENT: 'parents',
}

export const roleLabels: Record<UserRole, string> = {
  // ADMIN é o admin da plataforma; a escola é administrada pela secretaria (item 11 do QA)
  admin: 'Admin da plataforma',
  secretary: 'Secretaria',
  teacher: 'Professor',
  parents: 'Responsável',
}
