import { Badge } from "@/components/ui/badge"
import { UserRole } from "@/types/auth"

interface RoleBadgeProps {
  role: UserRole
}

const roleConfig = {
  ADMIN: {
    label: 'Administrador',
    variant: 'default' as const,
    className: 'bg-brand-600 hover:bg-brand-700'
  },
  SECRETARY: {
    label: 'Secretaria',
    variant: 'secondary' as const,
    className: 'bg-highlight-600 hover:bg-highlight-700 text-white'
  },
  TEACHER: {
    label: 'Professor',
    variant: 'default' as const,
    className: 'bg-success-600 hover:bg-success-700'
  },
  PARENT: {
    label: 'Responsável',
    variant: 'outline' as const,
    className: 'bg-orange-600 hover:bg-orange-700 text-white border-orange-600'
  }
}

export function RoleBadge({ role }: RoleBadgeProps) {
  const config = roleConfig[role]

  return (
    <Badge variant={config.variant} className={config.className}>
      {config.label}
    </Badge>
  )
}
