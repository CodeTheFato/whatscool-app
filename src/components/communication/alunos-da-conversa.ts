// De qual aluno é a conversa, para a lista da equipe (item 20 do QA: a lista mostrava só o nome do
// responsável). A conversa não guarda o aluno: vem do comunicado individual, quando há, ou dos
// filhos do responsável (só os da turma, se o comunicado é de uma turma). Antes era sempre o primeiro
// filho, errado para quem tem mais de um.
const lista = new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" })

interface ConversaComParticipantes {
  announcement?: { classId?: string | null; student?: { user?: { name?: string | null } | null } | null } | null
  participants?: {
    user?: {
      role?: string
      parent?: {
        studentParents?: { student?: { classId?: string | null; user?: { name?: string | null } | null } | null }[]
      } | null
    } | null
  }[]
}

export function alunosDaConversa(conversa: ConversaComParticipantes): string {
  const doComunicado = conversa.announcement?.student?.user?.name
  if (doComunicado) return doComunicado

  const responsavel = conversa.participants?.find((p) => p.user?.role === "PARENT")?.user
  let vinculos = (responsavel?.parent?.studentParents ?? []).filter((sp) => sp.student?.user?.name)
  const turma = conversa.announcement?.classId
  if (turma && vinculos.some((sp) => sp.student?.classId === turma)) {
    vinculos = vinculos.filter((sp) => sp.student?.classId === turma)
  }
  const filhos = vinculos.map((sp) => sp.student!.user!.name!)

  if (filhos.length === 1) return filhos[0]
  // Mais de um filho: só os primeiros nomes, para caber na lista
  return lista.format(filhos.map((nome) => nome.split(" ")[0]))
}
