import { prisma } from "@/lib/prisma"
import type { ClassData, StudentData } from "@/components/communication/NewCommunicationModal"

export async function getRecipients(
  schoolId: string,
  options?: { classIds?: string[] }
): Promise<{
  classes: ClassData[]
  students: StudentData[]
}> {
  const classWhere: Record<string, unknown> = { schoolId }
  const studentWhere: Record<string, unknown> = { schoolId }

  if (options?.classIds) {
    classWhere.id = { in: options.classIds }
    studentWhere.classId = { in: options.classIds }
  }

  const [classes, students] = await Promise.all([
    prisma.class.findMany({
      where: classWhere,
      include: {
        students: {
          include: {
            studentParents: {
              include: {
                parent: {
                  include: {
                    user: {
                      select: { id: true, isActive: true },
                    },
                  },
                },
              },
            },
          },
        },
        academicYear: { select: { year: true } },
      },
      orderBy: [
        { academicYear: { year: "desc" } },
        { grade: "asc" },
        { name: "asc" },
      ],
    }),
    prisma.student.findMany({
      where: studentWhere,
      include: {
        user: {
          select: { id: true, name: true, isActive: true },
        },
        class: {
          select: { id: true, name: true },
        },
        studentParents: {
          include: {
            parent: {
              include: {
                user: {
                  select: { id: true, name: true, isActive: true },
                },
              },
            },
          },
        },
      },
      orderBy: { user: { name: "asc" } },
    }),
  ])

  const formattedClasses: ClassData[] = classes.map((cls) => {
    const uniqueParentIds = new Set<string>()
    cls.students.forEach((student) => {
      student.studentParents.forEach((sp) => {
        uniqueParentIds.add(sp.parent.user.id)
      })
    })
    return {
      id: cls.id,
      name: cls.name,
      parentCount: uniqueParentIds.size,
    }
  })

  const formattedStudents: StudentData[] = students
    .map((student) => ({
      id: student.id,
      name: student.user.name,
      classId: student.class?.id || null,
      className: student.class?.name || "Sem turma",
      parents: student.studentParents
        .map((sp) => ({
          id: sp.parent.user.id,
          name: sp.parent.user.name,
        })),
    }))

  return { classes: formattedClasses, students: formattedStudents }
}

export async function getTotalSchoolParentCount(schoolId: string): Promise<number> {
  const studentParents = await prisma.studentParent.findMany({
    where: {
      student: { schoolId, status: "ACTIVE" },
    },
    select: { parentId: true },
    distinct: ["parentId"],
  })
  return studentParents.length
}
