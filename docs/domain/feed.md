# Feed da escola

## Visão geral

O feed junta numa linha do tempo, do mais novo para o mais antigo, tudo o que a escola publica para
a família: comunicados e atividades (lições, recados e eventos). O responsável reage aos posts,
confirma a presença dos filhos em eventos e vê no topo o bloco **"Precisa de você"** com o que está
pendente. A escola acompanha cada post: quem recebeu, quem leu, quem reagiu e quem confirmou
presença, exporta a lista de presença e manda um lembrete pelo WhatsApp para quem não respondeu.

O WhatsApp continua sendo o aviso; o feed é onde a família vê e responde, e onde fica o histórico.

- Contrato (tipos e rotas): `src/lib/feed/tipos.ts`
- Regras puras (cursor, prazos, dias, resumo): `src/lib/feed/regras.ts`, com testes em `regras.test.ts`
- Consultas: `src/lib/feed/pagina.ts` (páginas), `posts.ts` (posts e quem vê), `montagem.ts` (itens em lote)
- Serviços: `src/lib/feed/responsavel.ts` (responsável) e `src/lib/feed/escola.ts` (equipe)
- Rotas: `src/app/api/feed/**` (referência em [docs/api/endpoints.md](../api/endpoints.md#feed-da-escola))

---

## O que é um post

Um post é um **comunicado** (`announcements`) ou uma **atividade** (`activities`). A chave do post é
`comunicado:<id>` ou `atividade:<id>`, e a origem vai na URL: `/api/feed/comunicado/<id>`.

| Tipo no feed | Origem | Registro |
|---|---|---|
| `COMUNICADO` | comunicado | qualquer comunicado publicado |
| `LICAO` | atividade | `HOMEWORK` (`data` = entrega) |
| `RECADO` | atividade | `NOTE` |
| `EVENTO` | atividade | `EVENT` (`data` = data do evento) |

**Evento para várias turmas.** A secretaria cria um registro por turma, todos com o mesmo `group_id`.
No feed ele é um post só, identificado pelo registro de **menor id** do envio (o "canônico"). As
reações e as respostas de presença ficam nele; qualquer id do envio abre o mesmo post. Nesse caso
`turma` vem `null`.

`turma` no item: comunicado para a turma → a turma; para um aluno → a turma do aluno; para a escola
toda → `null`; atividade → a turma do registro (`null` no evento para várias turmas).

**Data da atividade.** O campo de data das telas manda só a data (`AAAA-MM-DD`). Ela é gravada como
**12:00 UTC** daquele dia (09:00 em Brasília, `lerDataDaAtividade` em `src/lib/utils/datas.ts`), para o
horário de Brasília (cartões, painel, feed) e a data UTC (grade do calendário) mostrarem o mesmo dia.
Antes era gravada à meia-noite UTC, que é 21:00 da véspera em Brasília; a migration
`20270102100000_datas_das_atividades_ao_meio_dia` passou as datas já gravadas à meia-noite UTC para o
meio-dia. Data e hora ISO (pela API) ficam como vieram. Nas regras do feed, a data de uma atividade vale
pelo **dia do calendário em Brasília** em que ela cai.

---

## Quem vê cada post

É o mesmo que cada pessoa já vê na Comunicação e na Agenda.

**Responsável**

- **Comunicado:** ele é destinatário na plataforma (linha `PLATFORM` em `announcement_recipients`).
  Os destinatários são definidos ao publicar (escola toda, turma ou aluno).
- **Atividade:** é de uma turma de um filho e foi publicada para os pais (`send_to_parents` e
  `published_at`). Como na Agenda, não depende de linha em `activity_recipients`: quem chegou depois da
  publicação também vê.
- Só posts da escola dele. Post que ele não vê responde `404` (sem dizer se existe).
- `filhos` no item: os filhos a quem o post se refere (escola toda → todos; turma → os da turma;
  aluno → aquele filho; atividade → os filhos nas turmas do envio). `?filho=` filtra o feed por isso.

**Equipe**

- Admin e secretaria: todos os posts da escola.
- Professor: comunicados para a escola toda, para as turmas dele ou que ele publicou, e atividades das
  turmas dele. Post fora disso: `403`. Num post para várias turmas ele vê só as famílias e os alunos
  das turmas dele (resumo, reações e presença).
- `GET /api/feed/escola?turma=` mostra o que as famílias daquela turma veem; o resumo conta só as
  famílias dela. Sem `turma`: tudo o que a pessoa acompanha. Professor em turma que não dá: `403`.

---

## Paginação

Uma consulta (`pagina.ts`) junta comunicados e atividades, ordena por `published_at` decrescente e,
no empate, pela chave do post (decrescente, `COLLATE "C"`), e corta no cursor. O cursor é opaco
(base64url de `{ publicadoEm, chave }` do último item) e a página seguinte começa logo depois dele:
nada se repete nem fica de fora, mesmo com posts publicados no mesmo instante. `limite` vai de 1 a 50
(padrão 20). Os detalhes vêm em lote (posts, leituras, reações, presença): o número de consultas não
cresce com o tamanho da página.

---

## Leitura e ciente

Reaproveitam o que já existe:

- `lido`: `read_at` da linha `PLATFORM` do responsável. Comunicado: `AnnouncementService.markRead`.
  Atividade: `ActivityService.markRead` (no evento para várias turmas, abrir marca todos os registros).
  Responsável sem linha (chegou depois da publicação): a linha nasce já lida.
- `ciente`: `AnnouncementService.confirm`, só em comunicado com `requires_confirmation`.

---

## Reações

- Cinco reações: `CORACAO` ❤️, `PALMAS` 👏, `RISO` 😂, `UAU` 😮, `OBRIGADO` 🙏.
- Só em post com `allow_reactions` (padrão ligado ao publicar). Sem isso: `400` "Este post não aceita reações".
- Uma reação por responsável em cada post: `PUT` grava ou troca, `DELETE` tira.
- O responsável vê só as contagens e a reação dele. Quem reagiu, só a escola vê (`/interacoes`).

---

## Confirmação de presença

- Só em post com `requests_rsvp` (escolhido ao publicar, padrão desligado).
- Uma resposta por **aluno**: qualquer responsável do aluno responde ou muda; vale a última, e a escola
  vê quem respondeu.
- O aluno precisa ser filho de quem responde e destinatário do post; senão `403`.
- `VOU` leva de 1 a 10 pessoas, contando o aluno; `NAO_VOU` grava 0.
- **Prazo:** `rsvp_deadline` do post; sem ele, num evento, o **dia do evento inteiro**: até 23:59:59 do
  dia de `due_date` em Brasília (não a véspera); sem os dois, não encerra. Depois do prazo a presença
  fica `encerrada` e respostas e lembretes recebem `409` ("O prazo para confirmar a presença terminou
  em 10/01/2027 às 23:59", horário de Brasília).
- Ao publicar, `prazoDaPresenca` aceita data e hora ISO ou só a data (`AAAA-MM-DD`, vale até 23:59 desse
  dia em Brasília). Vazio: sem prazo próprio. Prazo no passado ou inválido: `400`.

**Quem são os alunos destinatários** (para a escola): comunicado → alunos ativos do público (escola,
turma ou aluno) que têm pelo menos um responsável entre os destinatários; atividade → alunos ativos das
turmas do envio. Quem respondeu e depois mudou de turma continua na lista com a resposta dada.

---

## Precisa de você

O bloco no topo do feed do responsável (`GET /api/feed/precisa-de-voce`):

| Lista | O que entra |
|---|---|
| `cientesPendentes` | Comunicados que pedem ciente e ele ainda não deu |
| `presencasPendentes` | Posts com presença aberta em que algum filho dele ainda não tem resposta (`filhos` = os que faltam; `quando` = prazo) |
| `licoesParaAmanha` | Lições com entrega amanhã |
| `eventosDeHoje` | Eventos de hoje |
| `autorizacoesPendentes` | Autorizações `PENDING` dos filhos |

"Hoje" e "amanhã" são dias do horário de Brasília (00:00 a 23:59 de São Paulo), não do servidor nem
UTC, e a lição ou o evento entra pelo dia do calendário da data dele (gravada ao meio-dia UTC, cai no
mesmo dia em Brasília). `total` é a soma das cinco listas.

---

## Visão da escola

- **Feed da turma** (`/api/feed/escola`): cada post com `resumo`: `destinatarios` (responsáveis na
  plataforma, cada um uma vez), `leram`, `reacoes` e, se pede presença, os totais
  (`vao`, `naoVao`, `semResposta`, `pessoas`).
- **Interações** (`/interacoes`): quem reagiu (nome, reação e quando) e a presença por turma e por aluno,
  com quem respondeu e quando.
- **Exportação** (`/presenca.csv`): a lista por aluno em CSV para o Excel em português: UTF-8 com BOM,
  `;` como separador, CRLF, colunas `Turma;Aluno;Resposta;Pessoas;Respondido por;Respondido em`.
  Texto que o Excel leria como fórmula (`=`, `+`, `-`, `@` no começo) ganha um apóstrofo.

### Lembrete de presença

`POST /api/feed/<origem>/<id>/lembrete-presenca` manda WhatsApp aos responsáveis dos alunos
destinatários (no escopo de quem pede) que ainda não têm resposta:

- **Um lembrete por post a cada 24 horas.** Antes disso a resposta é `409`: "Um lembrete já foi enviado
  em 01/01 às 18:00. O próximo pode sair a partir de 02/01 às 18:00." (horário de Brasília). O último
  lembrete fica em `rsvp_reminder_sent_at` e só é gravado quando pelo menos uma mensagem entrou na
  fila: sem fila, escola em implantação ou todos já responderam, o post continua liberado. O post é
  reservado antes de enviar, para dois cliques ao mesmo tempo não mandarem dois lembretes (o segundo
  recebe `409`); se nada entrou na fila, a reserva é desfeita. No evento para várias turmas a data vai
  em todos os registros do envio. A presença (`interacoes.presenca`) traz `ultimoLembreteEm` e
  `proximoLembreteEm` (`null` = pode enviar agora), para a tela mostrar quando foi o último e
  desabilitar o botão.
- Mesmo caminho dos avisos: fila do SQS, lambda `whatsapp-notifier`, mesmo template, com o título
  `Confirme a presença: <título>`. Na atividade a lambda põe o tipo na frente, como em todo aviso de
  atividade (`Evento: Confirme a presença: <título>`); ficou assim de propósito, sem mexer na lambda.
- Um WhatsApp por número (`recipientsWithPhone`), só responsáveis com celular. Comunicado: só quem é
  destinatário do post.
- Escola em implantação (`escolaImplantada`), todos responderam ou fila não configurada
  (`SQS_WHATSAPP_QUEUE_URL` vazia, como no ambiente local e nos testes): nada sai e a resposta é
  `{ enviados: 0, motivo }`, sem erro. `motivo`: `SEM_PENDENTES`, `ESCOLA_EM_IMPLANTACAO`,
  `ENVIO_INATIVO`, `SEM_CELULAR` (quem falta não tem celular), `JA_EM_ENVIO` (as mensagens desses
  responsáveis ainda estão saindo) ou `FALHA_NO_ENVIO` (a fila recusou; a reserva de 24 horas é
  desfeita e dá para tentar de novo). A tela explica cada um em palavras simples.
- O lembrete **reaproveita a linha de entrega `WHATSAPP`** do responsável no post
  (`announcement_recipients` / `activity_recipients`): o envio único da lambda reserva essa linha, então
  para o lembrete sair ela volta para pendente (ou nasce, se o post não foi pelo WhatsApp). O resultado
  do aviso original nessa linha é substituído pelo do lembrete, e o painel de entregas passa a mostrar o
  envio mais recente (o lembrete), não o aviso original. Linha reservada e ainda sem resultado (a lambda
  está enviando) fica como está e esse responsável não recebe o lembrete agora.
- `enviados` é quantas mensagens entraram na fila; `motivo` é `null` quando alguma entrou.

---

## Tabelas

Comunicados e atividades ganharam as opções escolhidas ao publicar:

| Coluna | Tipo | Descrição |
|---|---|---|
| `allow_reactions` | Boolean | Aceita reações (padrão `true`) |
| `requests_rsvp` | Boolean | Pede confirmação de presença (padrão `false`) |
| `rsvp_deadline` | DateTime? | Prazo da presença; vazio = fim do dia do evento (atividade) ou sem prazo |
| `rsvp_reminder_sent_at` | DateTime? | Último lembrete de presença que pôs mensagem na fila (um a cada 24 horas) |

Índice novo: `activities (school_id, published_at)`.

### `post_reactions`

| Campo | Tipo | Descrição |
|---|---|---|
| id | UUID PK | — |
| school_id | FK → schools | Escola |
| user_id | FK → users | Responsável que reagiu |
| announcement_id | FK? → announcements | Post comunicado |
| activity_id | FK? → activities | Post atividade (registro canônico do envio) |
| reaction | `PostReactionType` | `CORACAO`, `PALMAS`, `RISO`, `UAU`, `OBRIGADO` |
| created_at / updated_at | DateTime | — |

Únicos `(announcement_id, user_id)` e `(activity_id, user_id)`. CHECK: exatamente um dos dois posts.

### `event_rsvps`

| Campo | Tipo | Descrição |
|---|---|---|
| id | UUID PK | — |
| school_id | FK → schools | Escola |
| student_id | FK → students | Aluno |
| responded_by_id | FK → users | Responsável que respondeu por último |
| announcement_id | FK? → announcements | Post comunicado |
| activity_id | FK? → activities | Post atividade (registro canônico do envio) |
| response | `RsvpResponse` | `ATTENDING` (`VOU`) ou `NOT_ATTENDING` (`NAO_VOU`) |
| guests | Int | Pessoas, contando o aluno (o `pessoas` do contrato) |
| created_at / updated_at | DateTime | — |

Únicos `(announcement_id, student_id)` e `(activity_id, student_id)`. CHECKs: exatamente um dos dois
posts; `ATTENDING` com 1 a 10 pessoas e `NOT_ATTENDING` com 0.

As duas tabelas têm RLS ligado sem políticas, como as demais (migration
`20261212200000_enable_rls`): a Data API do Supabase não as vê, e o Prisma, dono das tabelas, não é
afetado. Migration: `20270102090000_feed_da_escola`.

---

## Rotas

| Método | Rota | Quem | Resposta |
|---|---|---|---|
| GET | `/api/feed?cursor=&limite=20&filho=` | Responsável | `PaginaDoFeed` |
| GET | `/api/feed/precisa-de-voce` | Responsável | `PrecisaDeVoce` |
| GET | `/api/feed/<origem>/<id>` | Responsável / equipe | `ItemDoFeed` / `ItemDoFeedDaEscola` |
| POST | `/api/feed/<origem>/<id>/lido` | Responsável | `{ lido: true }` |
| POST | `/api/feed/comunicado/<id>/ciente` | Responsável | `{ cienteEm }` |
| PUT / DELETE | `/api/feed/<origem>/<id>/reacao` | Responsável | `ReacoesDoPost` |
| PUT | `/api/feed/<origem>/<id>/presenca` | Responsável | `PresencaDoPost` |
| GET | `/api/feed/escola?turma=&cursor=&limite=20` | Equipe | `PaginaDoFeedDaEscola` |
| GET | `/api/feed/<origem>/<id>/interacoes` | Equipe | `InteracoesDoPost` |
| GET | `/api/feed/<origem>/<id>/presenca.csv` | Equipe | `text/csv` |
| POST | `/api/feed/<origem>/<id>/lembrete-presenca` | Equipe | `{ enviados, motivo }` |

Criar comunicado (`POST /api/announcements`) e atividade (`POST /api/activities`) aceita
`permiteReacoes`, `pedePresenca` e `prazoDaPresenca`. Ainda não há edição de comunicados nem de
atividades.

### Erros que as telas tratam

| Status | Quando | Mensagem |
|---|---|---|
| 400 | Cursor adulterado | "Cursor inválido" |
| 400 | Reação fora da lista | "Reação inválida" |
| 400 | Post sem reações | "Este post não aceita reações" |
| 400 | Post sem presença (responder, CSV, lembrete) | "Este post não pede confirmação de presença" |
| 400 | Pessoas fora de 1 a 10 | "Informe quantas pessoas vão, contando o aluno: de 1 a 10" |
| 400 | Ciente em atividade | "Só comunicados pedem ciente" |
| 403 | Aluno de outra família (presença, `?filho=`) | "Você não é responsável por este aluno" |
| 403 | Filho que não recebe o post | "Este aluno não é destinatário deste post" |
| 403 | Professor fora das turmas dele | "Você não dá aula nesta turma" / "Você não dá aula para as turmas deste post" |
| 404 | Post que a pessoa não vê, origem inválida | "Post não encontrado" |
| 409 | Presença encerrada (responder, lembrete) | "O prazo para confirmar a presença terminou em …" |
| 409 | Lembrete em menos de 24 horas | "Um lembrete já foi enviado em dd/mm às HH:MM. O próximo pode sair a partir de dd/mm às HH:MM." |

---

## Dados de demonstração

`prisma/seed-demo.ts` cria, de forma idempotente (também em bancos que já tinham a demonstração): o
evento "Piquenique de volta às aulas" para o 1º ano A e o 2º ano B com presença aberta e três
respostas (Lucas e Sofia, filhos do pai demo, ficam sem resposta para o "Precisa de você" dele), o
comunicado "Horário de entrada a partir de fevereiro" pedindo ciente, e reações em posts recentes.
