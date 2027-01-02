import Link from "next/link"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { BookOpen, CalendarDays, Mail, MailOpen } from "lucide-react"
import { authOptions } from "@/lib/auth"
import { getPainelDoResponsavel } from "@/lib/queries/dashboard"
import { formatarData, formatarDiaDaSemana } from "@/lib/utils/datas"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"

const iniciais = (nome: string) =>
  nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0])
    .join("")

// Item 5 do QA: o painel era fixo ("Bem-vinda, Ana!", filhos e eventos inventados, links para telas inexistentes).
export default async function ParentsDashboard() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.schoolId) redirect("/login")

  const painel = await getPainelDoResponsavel(session.user.schoolId, session.user.id)
  const primeiroNome = session.user.name?.split(" ")[0] ?? ""

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold mb-2">Olá, {primeiroNome}!</h1>
        <p className="text-muted-foreground">
          {painel.comunicadosNaoLidos > 0
            ? `Você tem ${painel.comunicadosNaoLidos} ${painel.comunicadosNaoLidos === 1 ? "comunicado não lido" : "comunicados não lidos"}.`
            : "Você está em dia com os comunicados da escola."}
        </p>
      </div>

      <section>
        <h2 className="text-xl font-semibold mb-4">{painel.filhos.length === 1 ? "Seu filho" : "Seus filhos"}</h2>
        {painel.filhos.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-sm text-muted-foreground">
              Nenhum aluno ligado à sua conta. Fale com a secretaria da escola.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {painel.filhos.map((filho) => (
              <Card key={filho.id}>
                <CardHeader>
                  <div className="flex items-center gap-4">
                    <Avatar className="h-14 w-14">
                      <AvatarFallback className="text-lg">{iniciais(filho.nome)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <CardTitle>{filho.nome}</CardTitle>
                      <CardDescription>{filho.turma ?? "Sem turma definida"}</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between rounded-lg bg-muted p-3">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <BookOpen className="h-4 w-4 text-warning-600" />
                      Lições para entregar
                    </span>
                    <Badge variant={filho.licoesAEntregar === 0 ? "outline" : "secondary"}>{filho.licoesAEntregar}</Badge>
                  </div>
                  <div className="rounded-lg border border-highlight-200 bg-highlight-50 p-3">
                    <p className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <CalendarDays className="h-3.5 w-3.5" />
                      Próximo evento
                    </p>
                    <p className="text-sm font-medium text-highlight-900">
                      {filho.proximoEvento
                        ? `${filho.proximoEvento.title} · ${formatarDiaDaSemana(filho.proximoEvento.dueDate)}`
                        : "Nenhum evento marcado"}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/parents/activities">Ver agenda</Link>
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/parents/children">Turma e professores</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Comunicados recentes</CardTitle>
            <CardDescription>Os últimos que a escola enviou para você</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/parents/messages">Abrir comunicação</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {painel.comunicados.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum comunicado ainda.</p>
          ) : (
            <ul className="space-y-3">
              {painel.comunicados.map((c) => (
                <li key={c.id} className="flex items-start gap-3 border-b pb-3 last:border-0 last:pb-0">
                  {c.lido ? (
                    <MailOpen className="mt-0.5 h-4 w-4 text-muted-foreground" aria-label="Lido" />
                  ) : (
                    <Mail className="mt-0.5 h-4 w-4 text-brand-600" aria-label="Não lido" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${c.lido ? "" : "font-semibold"}`}>{c.title}</p>
                    {c.confirmacaoPendente && <p className="text-xs text-warning-700">A escola pediu confirmação de leitura</p>}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatarData(c.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
