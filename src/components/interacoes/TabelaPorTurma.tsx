// Presença por turma: uma linha por turma, com os mesmos números dos cartões.
import type { ResumoDePresenca } from "@/lib/feed/tipos"

const COLUNAS = [
  { chave: "vao", rotulo: "Vão" },
  { chave: "naoVao", rotulo: "Não vão" },
  { chave: "semResposta", rotulo: "Sem resposta" },
  { chave: "pessoas", rotulo: "Pessoas" },
] as const

export function TabelaPorTurma({ turmas, idDoTitulo }: { turmas: ResumoDePresenca["porTurma"]; idDoTitulo: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm" aria-labelledby={idDoTitulo}>
        <thead className="bg-muted/50">
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Turma
            </th>
            {COLUNAS.map((c) => (
              <th key={c.chave} scope="col" className="px-3 py-2 text-right font-medium whitespace-nowrap">
                {c.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {turmas.map((t) => (
            <tr key={t.turmaId || t.turma}>
              <th scope="row" className="px-3 py-2 text-left font-medium whitespace-nowrap">
                {t.turma}
              </th>
              {COLUNAS.map((c) => (
                <td key={c.chave} className="px-3 py-2 text-right tabular-nums text-foreground">
                  {t[c.chave]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
