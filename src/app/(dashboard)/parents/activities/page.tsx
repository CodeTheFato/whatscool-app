import { redirect } from "next/navigation"

// A agenda do responsável virou o feed (Início). Links antigos (e-mails, favoritos) caem nas lições do feed.
export default function AgendaDoResponsavel() {
  redirect("/parents?tipo=LICAO")
}
