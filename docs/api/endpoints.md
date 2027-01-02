# Referência de Endpoints

## Visão Geral

- **Base URL:** `/api`
- **Auth:** JWT via NextAuth. Token enviado automaticamente via cookie.
- **Formato:** Request e response em JSON.
- **Erros:** `{ error: string, details?: unknown }` com status HTTP correto.

### Legenda de Auth

| Símbolo | Significado |
|---------|-------------|
| 🔓 | Público (sem autenticação) |
| 🔒 | Autenticado (qualquer role) |
| 👔 | ADMIN, SECRETARY |
| 📢 | ADMIN, SECRETARY, TEACHER |

---

## Health

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/api/health` | 🔓 | Health check |

---

## Interno (lambda do WhatsApp)

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| POST | `/api/internal/whatsapp` | 🔑 | Reserva envios (`claim`) e registra o resultado (`report`) |

🔑 = sem sessão, com `Authorization: Bearer <WHATSAPP_DELIVERY_SECRET>`. Só a lambda chama esta rota.

```json
{ "action": "claim", "items": [{ "type": "WHATSAPP_ACTIVITY", "entityId": "uuid", "recipientUserId": "uuid" }] }
→ { "results": [{ "claimed": true }] }

{ "action": "report", "items": [{ "type": "...", "entityId": "...", "recipientUserId": "...",
  "outcome": "sent | failed | retry | unconfirmed", "providerMessageId": "wamid...", "errorCode": "...", "errorMessage": "..." }] }
→ { "results": [{ "updated": true }] }
```

---

## Auth & Users

Fluxos completos em [docs/domain/acesso.md](../domain/acesso.md).

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| POST | `/api/auth/[...nextauth]` | 🔓 | NextAuth: provider `credentials` (equipe) e `codigo` (responsáveis) |
| GET | `/api/users` | 🔒 | Lista usuários da escola |
| POST | `/api/users` | 👔 | Cria a conta e envia o convite |
| POST | `/api/acesso/codigo` | 🔓 | Pede o código de entrada do responsável |
| POST | `/api/acesso/codigo/verificar` | 🔓 | Confere o código e devolve o ticket e as contas |
| POST | `/api/acesso/convite` | 🔓 | Equipe cria a senha pelo convite |
| POST | `/api/acesso/senha/esqueci` | 🔓 | Envia o link de senha nova |
| POST | `/api/acesso/senha/redefinir` | 🔓 | Grava a senha nova |
| POST | `/api/acesso/celular` | 👪 | Responsável pede código para trocar o celular |
| POST | `/api/acesso/celular/confirmar` | 👪 | Confirma a troca de celular |
| GET | `/api/convites` | 🏫 | Painel de convites da escola |
| POST | `/api/convites` | 🏫 | Envia os convites pendentes (escola toda ou turma) |
| POST | `/api/convites/[userId]` | 🏫 / 🛡️ | Reenvia o convite de uma pessoa |
| POST | `/api/webhooks/email` | assinatura | Resend: e-mail que volta ou vira reclamação |

🏫 secretaria da escola · 👪 responsável · 🛡️ admin (só para contas da secretaria)

### `POST /api/users`
```json
// Request
{ "name": "string", "email": "string", "role": "ADMIN|SECRETARY|TEACHER|PARENT", "phone?": "string" }

// Response 201
{ "user": { "id", "name", "email", "role" }, "convite": { "enviado": true, "canais": ["EMAIL"], "erro": null } }
```

### `POST /api/acesso/codigo`
```json
// Request: o contato digitado ou o token do convite
{ "entrada": "(11) 98765-4321 | email" }  ou  { "convite": "token" }

// Response 200 (igual para contato sem conta, sem enviar nada)
{ "pedidoId": "string", "contato": "(11) •••••-4321", "canal": "WHATSAPP|EMAIL" }
// 429: limite de pedidos · 502: a mensagem não saiu
```

### `POST /api/acesso/codigo/verificar`
```json
// Request
{ "pedidoId": "string", "codigo": "123456" }

// Response 200
{ "ticket": "string", "contas": [{ "userId", "nome", "escola", "filhos": ["Lucas"], "primeiroAcesso": true, "precisaNascimento": true }] }
```

Depois, a tela chama `signIn("codigo", { ticket, userId, nascimento: "YYYY-MM-DD", aceitouTermos: "true" })`.

### `POST /api/acesso/convite` e `POST /api/acesso/senha/redefinir`
```json
// Request
{ "token": "string", "senha": "string", "aceitouTermos": true }   // aceitouTermos só no convite

// Response 200 (para a tela entrar sozinha)
{ "email": "string", "schoolId": "string" }
```

### `POST /api/acesso/senha/esqueci`
```json
// Request
{ "email": "string" }

// Response 200 (sempre a mesma, exista a conta ou não)
{ "mensagem": "string" }
```

### `POST /api/acesso/celular` e `/confirmar`
```json
// Request
{ "celular": "(11) 98765-4321" }               → { "pedidoId", "contato" }
{ "pedidoId": "string", "codigo": "123456" }   → { "celular": "(11) •••••-4321", "contasAtualizadas": 1 }
```

### `POST /api/convites`
```json
// Request: sem classId, é a escola toda (e conclui a implantação)
{ "classId?": "string" }

// Response 200
{ "enviados": 120, "falharam": 2, "implantadaAgora": true }
```

---

## Schools

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/api/schools?page=1&limit=10&search=` | 🔓 | Lista escolas (paginado) |
| POST | `/api/schools` | 🔓 | Cria escola (onboarding) |
| GET | `/api/schools/[id]` | 🔓 | Detalhes da escola |
| PUT | `/api/schools/[id]` | 🔓 | Atualiza escola |
| DELETE | `/api/schools/[id]` | 🔓 | Deleta escola (se sem dados) |

> **Nota:** Endpoints de escolas são públicos no onboarding. Segurança será adicionada após MVP.

### `POST /api/schools`
```json
// Request
{
  "name": "string", "cnpj?": "string", "schoolType?": "string",
  "city": "string", "state": "string", "phone": "string", "email": "string",
  "whatsapp?": "string", "whatsappType?": "string"
}

// Response 201
{ "message": "string", "school": { "id", "name", "email", "city", "state" } }
```

### `PUT /api/schools/[id]`
```json
// Request (partial update)
{
  "schoolName?": "string", "taxId?": "string", "schoolType?": "string",
  "city?": "string", "state?": "string", "mainEmail?": "string",
  "officePhone?": "string", "whatsapp?": "string"
}

// Response 200
{ "message": "string", "school": { ...fullSchoolObject } }
```

---

## Students

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| POST | `/api/students` | 👔 | Cria aluno + responsáveis |
| GET | `/api/students/[id]` | 🔒 | Detalhes do aluno |
| PUT | `/api/students/[id]` | 👔 | Atualiza aluno + responsáveis |

> **Nota:** Lista de alunos é obtida via query helper no frontend, não via endpoint dedicado de GET /students.

### `POST /api/students`
```json
// Request
{
  "name": "string", "email": "string",
  "registrationId": "string", "dateOfBirth": "YYYY-MM-DD",
  "cpf?": "string", "classId?": "string", "healthInfo?": "string",
  "guardian1Name": "string", "guardian1Email": "string",
  "guardian1Phone": "string", "guardian1Kinship": "string",
  "guardian2Name?": "string", "guardian2Email?": "string",
  "guardian2Phone?": "string", "guardian2Kinship?": "string"
}

// Response 201
{ "student": { "id", "name", "email", "registrationId" }, "message": "string" }
```

---

## Teachers

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| POST | `/api/teachers` | 👔 | Cria professor + vínculos |
| GET | `/api/teachers/[id]` | 🔒 | Detalhes do professor |
| PUT | `/api/teachers/[id]` | 👔 | Atualiza professor + vínculos |

### `POST /api/teachers`
```json
// Request
{
  "name": "string", "email": "string", "phone": "string",
  "cpf?": "string", "dateOfBirth?": "YYYY-MM-DD",
  "registrationId?": "string", "specialization?": "string",
  "internalNotes?": "string", "observations?": "string",
  "assignments": [
    { "classId": "string", "subjectId?": "string", "role?": "MAIN|SUBJECT|ASSISTANT" }
  ]
}

// Response 201
{ "teacher": { "id", "name", "email", "registrationId" }, "message": "string" }
```

---

## Classes & Subjects

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/api/classes` | 🔒 | Lista turmas da escola |
| POST | `/api/classes` | 👔 | Cria turma (+ auto-create AcademicYear) |
| GET | `/api/subjects` | 🔒 | Lista disciplinas da escola |

### `POST /api/classes`
```json
// Request
{
  "name": "string", "grade": "string",
  "shift": "MORNING|AFTERNOON|EVENING|FULL_TIME",
  "academicYear": 2026, "maxStudents": 30
}

// Response 201
{ "id", "name", "grade", "shift", "academicYear", "maxStudents", "teacher": null, "message": "string" }
```

---

## Announcements

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/api/announcements` | 🔒 | Lista comunicados (staff: todos / parent: seus) |
| POST | `/api/announcements` | 📢 | Cria comunicado |
| PATCH | `/api/announcements/[id]/read` | 🔒 | Marca comunicado como lido |
| POST | `/api/announcements/[id]/reply` | 🔒 | Responde comunicado (lazy conversation) |

### `POST /api/announcements`
```json
// Request
{
  "audienceType": "CLASS|STUDENT",
  "classId?": "string", "studentId?": "string",
  "title": "string", "content": "string",
  "category": "COMUNICADOS|BOLETOS|ATRASO_BOLETOS|AVISOS",
  "notifyViaWhatsapp?": false, "allowReplies?": true, "requiresConfirmation?": false,
  // Feed da escola (docs/domain/feed.md)
  "permiteReacoes?": true, "pedePresenca?": false, "prazoDaPresenca?": "ISO, AAAA-MM-DD ou vazio"
}

// Response 201
{
  "announcement": { "id", "title", "content", "category", "audienceType", ... },
  "stats": {
    "recipientsCount": 15,
    "providers": ["PLATFORM", "WHATSAPP"],
    "platform": { "count": 15, "status": "SENT" },
    "whatsapp?": { "count": 15, "status": "PENDING", "queueEnqueued": true, ... }
  }
}
```

### `POST /api/announcements/[id]/reply`
```json
// Request
{ "message": "string" }

// Response 200
{
  "conversationId": "uuid",
  "message": { "id", "content", "createdAt", "sender": { "id", "name", "role", "avatar" } }
}
```

`POST /api/activities` (lição, evento, e o evento da secretaria para várias turmas) aceita os mesmos
três campos do feed. Prazo inválido ou no passado: `400` com `"Prazo da presença inválido"` ou
`"O prazo da presença já passou"`.

---

## Feed da escola

Regras em [docs/domain/feed.md](../domain/feed.md). Tipos das respostas em `src/lib/feed/tipos.ts`
(`PaginaDoFeed`, `ItemDoFeed`, `PrecisaDeVoce`, `ReacoesDoPost`, `PresencaDoPost`, `InteracoesDoPost`,
`PaginaDoFeedDaEscola`). `<origem>` é `comunicado` ou `atividade`; outra coisa responde `404`.

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/api/feed?cursor=&limite=20&filho=<studentId>` | 👪 | Linha do tempo do responsável (`PaginaDoFeed`) |
| GET | `/api/feed/precisa-de-voce` | 👪 | Pendências do responsável (`PrecisaDeVoce`) |
| GET | `/api/feed/<origem>/<id>` | 👪 / 📢 | Um post: `ItemDoFeed` para o responsável, `ItemDoFeedDaEscola` para a equipe |
| POST | `/api/feed/<origem>/<id>/lido` | 👪 | Marca como lido → `{ lido: true }` |
| POST | `/api/feed/comunicado/<id>/ciente` | 👪 | Ciente do comunicado → `{ cienteEm }` |
| PUT | `/api/feed/<origem>/<id>/reacao` | 👪 | Reage ou troca a reação → `ReacoesDoPost` |
| DELETE | `/api/feed/<origem>/<id>/reacao` | 👪 | Tira a reação → `ReacoesDoPost` |
| PUT | `/api/feed/<origem>/<id>/presenca` | 👪 | Confirma a presença de um filho → `PresencaDoPost` |
| GET | `/api/feed/escola?turma=<classId>&cursor=&limite=20` | 📢 | Feed da escola com o resumo de cada post (`PaginaDoFeedDaEscola`) |
| GET | `/api/feed/<origem>/<id>/interacoes` | 📢 | Quem reagiu e a presença por turma e por aluno (`InteracoesDoPost`) |
| GET | `/api/feed/<origem>/<id>/presenca.csv` | 📢 | Lista de presença em CSV (UTF-8 com BOM, `;`) |
| POST | `/api/feed/<origem>/<id>/lembrete-presenca` | 📢 | WhatsApp para quem não respondeu → `{ enviados, motivo }` |

👪 responsável · 📢 ADMIN e SECRETARY da escola; TEACHER só nas turmas em que dá aula (`403` fora delas).

`limite` vai de 1 a 50 (padrão 20). `proximoCursor: null` quer dizer que acabou; cursor inválido: `400`.

### `PUT /api/feed/<origem>/<id>/reacao`
```json
// Request
{ "reacao": "CORACAO|PALMAS|RISO|UAU|OBRIGADO" }

// Response 200
{ "permitidas": true, "total": 3, "contagem": { "CORACAO": 2, "PALMAS": 1 }, "minha": "CORACAO" }
```
`400` reação inválida ou post que não aceita reações · `404` post que o responsável não vê.

### `PUT /api/feed/<origem>/<id>/presenca`
```json
// Request (pessoas conta o aluno: 1 a 10 em VOU; em NAO_VOU é ignorado e grava 0)
{ "studentId": "uuid", "resposta": "VOU|NAO_VOU", "pessoas": 3 }

// Response 200
{ "prazo": "ISO|null", "encerrada": false,
  "respostas": [{ "studentId": "uuid", "aluno": "Lucas Oliveira", "resposta": "VOU", "pessoas": 3 }] }
```
`400` corpo inválido ou post sem presença · `403` aluno que não é filho de quem responde, ou filho que
não recebe o post · `404` post que o responsável não vê · `409` prazo encerrado
(`"O prazo para confirmar a presença terminou em 10/01/2027 às 18:00"`).

### `GET /api/feed/<origem>/<id>/presenca.csv`
Colunas `Turma;Aluno;Resposta;Pessoas;Respondido por;Respondido em` (resposta `Vai`, `Não vai` ou
`Sem resposta`; data `dd/mm/aaaa hh:mm` em Brasília). `Content-Disposition: attachment;
filename="presenca-<titulo>.csv"`. `400` se o post não pede presença.

### `POST /api/feed/<origem>/<id>/lembrete-presenca`
```json
// Response 200
{ "enviados": 2, "motivo": null }
```
`enviados` é quantas mensagens entraram na fila. Com `0`, `motivo` diz por quê: `SEM_PENDENTES`,
`ESCOLA_EM_IMPLANTACAO`, `ENVIO_INATIVO` (fila não configurada: ambiente local e testes), `SEM_CELULAR`,
`JA_EM_ENVIO` ou `FALHA_NO_ENVIO`. Um lembrete por post a cada 24
horas, contado só quando alguma mensagem entrou na fila; `interacoes.presenca` traz `ultimoLembreteEm`
e `proximoLembreteEm` (ISO; `null` = pode enviar agora). `400` post sem presença · `409` prazo encerrado
ou lembrete em menos de 24 horas (`"Um lembrete já foi enviado em 01/01 às 18:00. O próximo pode sair a
partir de 02/01 às 18:00."`, horário de Brasília).

---

## Chat — Staff Conversations

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/api/chat/conversations` | 🔒 | Lista conversas (filtros: type, unread, search) |
| POST | `/api/chat/conversations` | 🔒 | Cria conversa direta |
| GET | `/api/chat/conversations/[id]` | 🔒 | Detalhes + mensagens |
| PATCH | `/api/chat/conversations/[id]` | 🔒 | Mark read / update status |
| POST | `/api/chat/conversations/[id]/messages` | 🔒 | Envia mensagem |
| GET | `/api/chat/conversations/[id]/poll?lastMessageId=` | 🔒 | Polling novas mensagens |
| GET | `/api/chat/conversations/[id]/status` | 🔒 | Status + read receipts |
| GET | `/api/chat/conversations/badges` | 🔒 | Contagem de unread |

### `POST /api/chat/conversations`
```json
// Request
{ "parentUserId": "string", "message": "string", "subject?": "string" }

// Response 201
{ "id": "uuid", "message": "Conversa criada com sucesso" }
```

### `POST /api/chat/conversations/[id]/messages`
```json
// Request
{ "message": "string" }

// Response 200
{ "id", "body", "createdAt", "sender": { "id", "name", "role", "avatar" } }
```

### `PATCH /api/chat/conversations/[id]`
```json
// Request
{ "action": "mark_read" }
// or
{ "action": "update_status", "status": "OPEN|CLOSED" }
```

### `GET /api/chat/conversations/badges`
```json
// Response 200
{ "chatUnreadCount": 3, "announcementUnreadCount": 5 }
```

---

## Chat — Parent Conversations

| Método | Rota | Auth | Descrição |
|--------|------|------|-----------|
| GET | `/api/parents/conversations` | 🔒 | Lista conversas do responsável |
| GET | `/api/parents/conversations/[id]` | 🔒 | Detalhes + mensagens |
| POST | `/api/parents/conversations/[id]` | 🔒 | Envia mensagem |
| GET | `/api/parents/conversations/[id]/poll?lastMessageId=` | 🔒 | Polling |
| POST | `/api/parents/conversations/[id]/mark-read` | 🔒 | Marca como lida |
| GET | `/api/parents/conversations/[id]/status` | 🔒 | Status da conversa |

### `POST /api/parents/conversations/[id]`
```json
// Request
{ "message": "string" }

// Response 200
{ "id", "body", "createdAt", "sender": { ... } }
```

---

## Resumo por Role

### ADMIN / SECRETARY
Acesso completo: CRUD alunos, professores, turmas, comunicados, conversas, gestão de usuários.

### TEACHER
Pode: criar comunicados, listar turmas/alunos/disciplinas, participar de conversas, acompanhar o feed das turmas em que dá aula.
Não pode: CRUD de alunos/professores/turmas, gestão de usuários.

### PARENT
Pode: ver comunicados onde é destinatário, responder comunicados, participar de conversas, ver o feed, reagir e confirmar presença dos filhos.
Não pode: criar conversas diretamente, CRUD de nenhuma entidade.

### Público (sem auth)
Health check, onboarding (escola + ativação), validação de tokens.
