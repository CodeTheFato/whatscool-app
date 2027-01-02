import { test } from "node:test"
import assert from "node:assert/strict"
import { readdirSync, readFileSync, existsSync } from "node:fs"
import { join } from "node:path"

// No Supabase, a Data API lê o schema public com a chave pública do projeto. A migration
// 20261212200000_enable_rls ligou o RLS em todas as tabelas que existiam; cada tabela criada
// depois precisa do seu próprio "ALTER TABLE ... ENABLE ROW LEVEL SECURITY", na mesma migration
// ou numa seguinte. Este teste barra a tabela nova que esquecer disso.
const PASTA = join(process.cwd(), "prisma", "migrations")
const MIGRATION_DO_RLS = "20261212200000_enable_rls"

test("toda tabela criada depois da migration do RLS tem o RLS ligado", () => {
  const migrations = readdirSync(PASTA)
    .filter((nome) => existsSync(join(PASTA, nome, "migration.sql")))
    .sort()
  const inicio = migrations.indexOf(MIGRATION_DO_RLS)
  assert.ok(inicio >= 0, `migration ${MIGRATION_DO_RLS} não encontrada`)

  const criadas = new Map<string, string>()
  const comRls = new Set<string>()
  for (const nome of migrations.slice(inicio + 1)) {
    const sql = readFileSync(join(PASTA, nome, "migration.sql"), "utf8")
    for (const [, tabela] of sql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?"(?:public"\.")?([a-z0-9_]+)"/gi)) {
      criadas.set(tabela, nome)
    }
    for (const [, tabela] of sql.matchAll(/ALTER TABLE (?:ONLY )?"(?:public"\.")?([a-z0-9_]+)" ENABLE ROW LEVEL SECURITY/gi)) {
      comRls.add(tabela)
    }
  }

  const semRls = [...criadas].filter(([tabela]) => !comRls.has(tabela)).map(([tabela, nome]) => `${tabela} (${nome})`)
  assert.deepEqual(semRls, [], `Tabelas sem RLS: ${semRls.join(", ")}`)
})
