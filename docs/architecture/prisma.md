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

### Ambiente de produção

```bash
npx prisma migrate deploy
```

Aplica migrations pendentes sem gerar arquivos novos. Ideal para CI/CD e deploys.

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
