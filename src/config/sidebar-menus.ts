export type UserRole = 'admin' | 'secretary' | 'teacher' | 'parents'

export interface MenuItem {
  label: string
  href: string
  icon: string
}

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

export const sidebarMenus: Record<UserRole, MenuItem[]> = {
  admin: [
    { label: 'Painel', href: '/admin', icon: 'Home' },
    { label: 'Escolas', href: '/admin/schools', icon: 'Building2' },
    { label: 'Usuários', href: '/admin/users', icon: 'Users' },
    { label: 'Uso de IA', href: '/admin/ia', icon: 'Sparkles' },
  ],
  secretary: [
    { label: 'Painel', href: '/secretary', icon: 'Home' },
    { label: 'Calendário', href: '/secretary/calendar', icon: 'CalendarDays' },
    { label: 'Alunos', href: '/secretary/students', icon: 'Users' },
    { label: 'Professores', href: '/secretary/teachers', icon: 'GraduationCap' },
    { label: 'Turmas', href: '/secretary/classes', icon: 'School' },
    { label: 'Comunicação', href: '/secretary/communication', icon: 'MessageSquare' },
    { label: 'Convites', href: '/secretary/convites', icon: 'Send' },
    { label: 'Uso de IA', href: '/secretary/ia', icon: 'Sparkles' },
  ],
  teacher: [
    { label: 'Painel', href: '/teacher', icon: 'Home' },
    { label: 'Agenda', href: '/teacher/activities', icon: 'Calendar' },
    { label: 'Calendário', href: '/teacher/calendar', icon: 'CalendarDays' },
    { label: 'Alunos', href: '/teacher/students', icon: 'Users' },
    { label: 'Turmas', href: '/teacher/classes', icon: 'School' },
    { label: 'Comunicação', href: '/teacher/communication', icon: 'MessageSquare' },
  ],
  parents: [
    { label: 'Painel', href: '/parents', icon: 'Home' },
    { label: 'Agenda', href: '/parents/activities', icon: 'Calendar' },
    { label: 'Calendário', href: '/parents/calendar', icon: 'CalendarDays' },
    { label: 'Filhos', href: '/parents/children', icon: 'Users' },
    { label: 'Comunicação', href: '/parents/messages', icon: 'MessageSquare' },
    { label: 'Minha conta', href: '/parents/conta', icon: 'UserCog' },
  ],
}
