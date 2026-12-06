import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { getRecipients } from "@/lib/queries/recipients"
import { getTeacherClassIds } from "@/lib/queries/classes"
import StaffCommunicationClient from "@/components/communication/StaffCommunicationClient"

export default async function TeacherCommunicationPage() {
  const session = await getServerSession(authOptions)

  if (!session?.user?.schoolId) {
    redirect("/login")
  }

  const classIds = await getTeacherClassIds(session.user.schoolId, session.user.id)
  const { classes, students } = await getRecipients(session.user.schoolId, { classIds })

  return (
    <StaffCommunicationClient
      role="teacher"
      initialClasses={classes}
      initialStudents={students}
    />
  )
}
