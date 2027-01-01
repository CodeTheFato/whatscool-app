# Usuários e Autenticação

## Visão Geral

O sistema de autenticação usa **NextAuth v4** com strategy **JWT** e dois providers: `credentials` (equipe: e-mail e senha) e `codigo` (responsáveis: código de 6 dígitos pelo WhatsApp ou e-mail, sem senha). Todo usuário pertence a exatamente uma escola (`schoolId`). O cadastro e o primeiro acesso estão em [acesso.md](acesso.md).

---

## Modelo de Dados

### `users`

Tabela central de autenticação. Todo ator do sistema (admin, secretária, professor, responsável, aluno) é um User.

| Campo | Tipo | Descrição |
|-------|------|-----------|
| id | UUID PK | — |
| school_id | FK → schools | Escola do usuário |
| name | String | Nome completo |
| email | String | Email |
| password | String | Hash bcrypt (vazio antes de ativação) |
| role | UserRole | Papel do usuário |
| avatar | String? | URL do avatar |
| phone | String? | Telefone |
| is_active | Boolean | `false` até ativação da conta |
| created_at | DateTime | — |
| updated_at | DateTime | — |

**Unique:** `(email, school_id)` — o mesmo email pode existir em escolas diferentes.

**Index:** `(school_id, email)` — busca rápida por email dentro da escola.

### Enums: `UserRole`

| Valor | Descrição | Área no sistema |
|-------|-----------|-----------------|
| `ADMIN` | Administrador da escola | `/admin` |
| `SECRETARY` | Secretária | `/secretary` |
| `TEACHER` | Professor | `/teacher` |
| `PARENT` | Responsável (pai/mãe) | `/parents` |
| `STUDENT` | Aluno (não implementado no MVP) | — |

### Relações 1:1 (Profiles)

Cada User pode ter **no máximo um** profile de cada tipo:

| Profile | Model | Condição |
|---------|-------|----------|
| `user.student` | `Student` | Se `role = STUDENT` |
| `user.teacher` | `Teacher` | Se `role = TEACHER` |
| `user.parent` | `Parent` | Se `role = PARENT` |

Esses profiles armazenam dados específicos do domínio (matrícula, CPF, especialização, etc.).

---

## Tabelas NextAuth

### `accounts`
Tabela padrão do NextAuth para OAuth providers. No Whatscool, usa apenas Credentials, então esta tabela existe para compatibilidade futura.

### `sessions`
Tabela de sessões. Com strategy JWT, sessões são armazenadas no token, não no banco. Existe para compatibilidade.

### `verification_tokens`
Tabela do NextAuth que não é mais usada. Os convites e links de senha nova ficam em `auth_tokens` ([acesso.md](acesso.md)).

| Campo | Tipo | Descrição |
|-------|------|-----------|
| identifier | String | Email do usuário |
| token | String (unique) | Token de ativação (hex 32 bytes) |
| expires | DateTime | Expiração (48h após criação) |

**Unique:** `(identifier, token)`

---

## Fluxo de Autenticação

### 1. Convite e primeiro acesso

O fluxo completo (convite, código para responsáveis, termos, troca de celular, implantação) está em
[acesso.md](acesso.md). Resumo:

```
Admin/Secretaria cria a conta (password="", isActive=false)
  → ConviteService.enviar(): token de 7 dias (só o sha256 vai para auth_tokens)
  → Equipe: e-mail (e WhatsApp) com /convite/<token> → cria a senha → entra
  → Responsável: WhatsApp (ou e-mail) com /convite/<token> → código de 6 dígitos → entra sem senha
```

### 2. Login

```
Equipe: POST /api/auth/callback/credentials
  → e-mail (sem diferenciar maiúsculas) + senha (bcrypt) + escola, se o e-mail está em mais de uma
  → limite: 10 erros por e-mail e 50 por IP em 15 minutos

Responsável: POST /api/auth/callback/codigo
  → ticket do código conferido + conta escolhida + data de nascimento (aparelho novo) + termos (primeiro acesso)
```

**Contas de demonstração.** Para testes rápidos, a tela de login lista as contas criadas por `yarn db:seed` e `yarn db:seed:demo`, e um clique entra com a conta escolhida. A lista fica em `src/config/demo-accounts.ts` e só aparece em `next dev` ou com a variável `DEMO_LOGIN=true` (em ambiente de teste). Num build de produção sem essa variável, a lista não aparece e nenhuma senha vai para o navegador. `DEMO_LOGIN=false` esconde a lista também em desenvolvimento.

### 3. Session (JWT)

```
Token JWT contém:
  - id, email, name, role, schoolId, schoolName, avatar
  - sessionVersion e loginAt

Expiração: 90 dias para responsáveis, 30 para a equipe
A cada requisição: a conta precisa existir, estar ativa e ter a mesma session_version
(senha nova ou celular trocado pela escola derrubam as outras sessões)
Custom pages: signIn → /login
```

---

## Middleware de Proteção de Rotas

**Arquivo:** `src/proxy.ts` (no Next 16, o antigo `middleware.ts`)

Protege prefixos baseado em role:

| Prefixo | Role permitido |
|---------|---------------|
| `/admin/*` | ADMIN |
| `/secretary/*` | SECRETARY |
| `/teacher/*` | TEACHER |
| `/parents/*` | PARENT |

**Comportamento:**
1. Rota não protegida → passa direto
2. Sem token → redireciona para `/login?callbackUrl=...`
3. Role errado → redireciona para a área correta do usuário

---

## API Guards (`src/lib/api/auth.ts`)

### `requireAuth()`
Retorna o usuário autenticado ou lança `ApiError(401)`.

```ts
interface AuthUser {
  id: string
  name: string
  email: string
  role: string
  schoolId: string
  phone: string | null
  isActive: boolean
}
```

Fluxo interno:
1. `getServerSession(authOptions)` → obtém session do JWT
2. `prisma.user.findUnique({ id })` → busca dados frescos no DB
3. Retorna `AuthUser` ou lança erro

### `requireRole(roles: string[])`
Chama `requireAuth()` + verifica se `user.role` está no array. Lança `ApiError(403)` se não.

**Uso típico nos route handlers:**
```ts
const user = await requireRole(["ADMIN", "SECRETARY"])
// user.schoolId garante scoping multi-tenant
```

---

## UserService (`src/lib/services/user.service.ts`)

| Método | Descrição |
|--------|-----------|
| `list(schoolId)` | Lista todos os usuários da escola |
| `create(schoolId, { name, email, role, phone? })` | Cria usuário inativo, sem senha |
| `createAccount(admin, dados)` | Admin cria a conta e envia o convite (`ConviteService`) |

### Regras de Negócio

- Email único por escola, sem diferenciar maiúsculas (permite o mesmo email em escolas diferentes)
- Senha mínima: 8 caracteres
- Convite vale 7 dias e só funciona uma vez; link de senha nova vale 1 hora
- Conta criada com `isActive: false` e `password: ""` (vazio); fica ativa no primeiro acesso
- Só contas com `isActive: true` conseguem fazer login
