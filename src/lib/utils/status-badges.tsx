import { Badge } from "@/components/ui/badge"

const STUDENT_STATUSES: Record<string, { label: string; className: string }> = {
  ACTIVE: {
    label: "Ativo",
    className: "bg-success-100 text-success-700 dark:bg-success-900 dark:text-success-300",
  },
  INACTIVE: {
    label: "Inativo",
    className: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
  },
  TRANSFERRED: {
    label: "Transferido",
    className: "bg-warning-100 text-warning-700 dark:bg-warning-900 dark:text-warning-300",
  },
  GRADUATED: {
    label: "Formado",
    className: "bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-300",
  },
}

const TEACHER_STATUSES: Record<string, { label: string; className: string }> = {
  ACTIVE: {
    label: "Ativo",
    className: "bg-success-100 text-success-700 dark:bg-success-900 dark:text-success-300",
  },
  ON_LEAVE: {
    label: "Afastado",
    className: "bg-warning-100 text-warning-700 dark:bg-warning-900 dark:text-warning-300",
  },
  INACTIVE: {
    label: "Inativo",
    className: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
  },
}

export function getStudentStatusBadge(status: string) {
  const config = STUDENT_STATUSES[status]
  if (!config) return <Badge variant="outline">{status}</Badge>
  return (
    <Badge variant="secondary" className={config.className}>
      {config.label}
    </Badge>
  )
}

export function getTeacherStatusBadge(status: string) {
  const config = TEACHER_STATUSES[status]
  if (!config) return <Badge variant="outline">{status}</Badge>
  return (
    <Badge variant="secondary" className={config.className}>
      {config.label}
    </Badge>
  )
}
