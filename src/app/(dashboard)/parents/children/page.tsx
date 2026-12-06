import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { getFilhosDoResponsavel } from "@/lib/queries/dashboard"
import { formatarData } from "@/lib/utils/datas"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

// Item 12 do QA: a tela era só o título "Filhos - Pais".
export default async function PaisFilhosPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")

  const filhos = await getFilhosDoResponsavel(session.user.schoolId, session.user.id)

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Filhos</h1>
        <p className="text-muted-foreground">Turma e professores de cada aluno ligado à sua conta.</p>
      </div>

      {filhos.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground">
            Nenhum aluno ligado à sua conta. Fale com a secretaria da escola.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {filhos.map((filho) => (
            <Card key={filho.id}>
              <CardHeader>
                <CardTitle>{filho.nome}</CardTitle>
                <CardDescription>
                  {filho.turma ? filho.turma.name : "Sem turma definida"} · nascimento em {formatarData(filho.dataDeNascimento)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <h3 className="mb-2 text-sm font-medium">Professores da turma</h3>
                {filho.professores.length === 0 ? (
                  <p className="text-sm text-muted-foreground">A escola ainda não informou os professores.</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {filho.professores.map((professor, i) => (
                      <li key={`${professor.nome}-${i}`} className="flex justify-between gap-3">
                        <span>{professor.nome}</span>
                        <span className="text-muted-foreground">{professor.disciplina ?? "Professor(a) da turma"}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-4 text-xs text-muted-foreground">Parentesco informado: {filho.parentesco}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </main>
  )
}
