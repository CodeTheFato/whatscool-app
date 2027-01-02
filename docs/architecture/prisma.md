# Prisma – Comandos Úteis

Referência rápida dos comandos Prisma mais utilizados no projeto.

## Criar uma migration

Após alterar o arquivo `prisma/schema.prisma`, gere uma nova migration:

```bash
npx prisma migrate dev --name nome_da_migration
```

- Cria o arquivo SQL em `prisma/migrations/`
- Aplica a migration automaticamente no banco local
- Regenera o Prisma Client

> Use nomes descritivos em snake_case, ex: `add_confirmed_at_to_recipients`, `create_events_table`.

## Aplicar migrations no banco de dados

### Ambiente de desenvolvimento

```bash
npx prisma migrate dev
```

Aplica todas as migrations pendentes e regenera o client.

### Ambiente de produção (Supabase)

```bash
npx prisma migrate deploy
```

Aplica migrations pendentes sem gerar arquivos novos. Ideal para CI/CD e deploys.

O banco de produção fica no Supabase, região São Paulo (`sa-east-1`). As funções da Vercel rodam em `gru1` (`vercel.json`), perto do banco. O Supabase oferece duas conexões pelo pooler, em **Connect** no painel do projeto:

| Uso | Variável | Conexão | Porta |
|-----|----------|---------|-------|
| Migrations e seed (na sua máquina) | `DATABASE_URL` | Session pooler | 5432 |
| App na Vercel | `DATABASE_URL` | Transaction pooler | 6543 |
| Migrations no build da Vercel | `DIRECT_URL` | Session pooler | 5432 |

O `yarn build` roda `prisma migrate deploy` antes do `next build`. Pelo transaction pooler (6543) as migrations travam, porque precisam de uma conexão de sessão. Por isso a CLI do Prisma usa `DIRECT_URL` quando ela existe (`prisma.config.ts`), e o app continua em `DATABASE_URL`. Na Vercel, as duas variáveis são obrigatórias.

**Yarn na Vercel:** o projeto usa Yarn 4, guardado no próprio repositório em `.yarn/releases/yarn-4.12.0.cjs` e apontado pelo `yarnPath` do `.yarnrc.yml`. O `packageManager` do `package.json` diz a mesma versão para o Corepack (máquina local e CI). A Vercel instala com o Yarn 1, que lê o `yarnPath` e passa a execução para o Yarn 4, então o `yarn.lock` é respeitado sem nenhuma configuração no painel. Sem o `yarnPath`, o Yarn 1 resolve as dependências de novo, baixa versões mais novas e o build quebra com tipos incompatíveis entre o `pg` e o `@prisma/adapter-pg`. Para atualizar o Yarn, rode `yarn set version <versão> --yarn-path`, troque a versão no `packageManager` e faça commit do arquivo novo em `.yarn/releases/`.

O build de Preview (um por PR) também roda as migrations. Se as variáveis do banco valerem para Preview, a migration de um PR aberto entra no banco compartilhado antes do merge. Por isso elas ficam só em Production.

Para aplicar as migrations e criar o admin, guarde a URL do session pooler e as credenciais do admin num arquivo `.env.producao`. O `.gitignore` ignora `.env*`, então ele não vai para o repositório. Nunca coloque a senha do banco no código nem em mensagens:

```bash
DATABASE_URL="postgresql://postgres.<ref>:<senha>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"
SEED_ADMIN_EMAIL="<e-mail do admin da plataforma>"
SEED_ADMIN_PASSWORD="<senha forte, 12 caracteres ou mais>"
```

```bash
set -a; source .env.producao; set +a
npx prisma migrate deploy
yarn db:seed
```

Num banco que não é local, o seed se recusa a rodar sem `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD`, porque o admin padrão (`admin@whatschool.com.br` / `admin123`) está neste repositório público.

**Data API do Supabase:** o app não usa a API REST do Supabase, só o Prisma. A migration `20261212200000_enable_rls` liga o Row Level Security em todas as tabelas, sem políticas: a Data API não vê nenhuma linha, e o Prisma, que conecta como dono das tabelas, continua lendo tudo. **Tabela nova em migration futura precisa de `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.** O teste `src/lib/rls-das-migrations.test.ts` (em `yarn test:unit`) reprova a migration que criar tabela sem isso. Para garantir, desligue também a Data API no painel do Supabase.

## Resetar o banco de dados

```bash
npx prisma migrate reset
```

- Apaga todos os dados e tabelas
- Recria o banco aplicando todas as migrations do zero
- Executa o seed automaticamente ao final

> **Atenção:** esse comando apaga todos os dados. Use apenas em ambiente de desenvolvimento.

## Executar o seed

```bash
npx prisma db seed
```

Roda o script de seed configurado em `package.json`:

```json
"prisma": {
  "seed": "tsx prisma/seed.ts"
}
```

O arquivo de seed fica em `prisma/seed.ts`.

## Outros comandos úteis

| Comando | Descrição |
|---|---|
| `npx prisma generate` | Regenera o Prisma Client (sem rodar migrations) |
| `npx prisma studio` | Abre interface visual para navegar e editar dados |
| `npx prisma db push` | Sincroniza o schema com o banco sem criar migration (prototipagem) |
| `npx prisma format` | Formata o arquivo `schema.prisma` |
| `npx prisma validate` | Valida o schema sem aplicar nada |
