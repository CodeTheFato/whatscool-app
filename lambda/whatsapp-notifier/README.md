# WhatsApp Notifier Lambda

Lambda responsável por enviar notificações via WhatsApp para os responsáveis dos alunos. Consome mensagens de uma fila SQS e dispara via WhatsApp Business API (Meta Graph API).

## Arquitetura

```
Next.js App → SQS Queue → Lambda (esta) → WhatsApp Business API → Responsável
                              ↕
                  App: /api/internal/whatsapp (reserva e resultado)
```

1. A aplicação (AnnouncementService / ActivityService) cria uma linha WHATSAPP pendente por responsável e publica um job por responsável na fila SQS
2. A Lambda é acionada pelo gatilho da fila, em lotes de até 10 mensagens
3. A Lambda **reserva** no app o envio de cada responsável do lote (`claim`). Quem já foi reservado ou encerrado não é enviado de novo
4. Envia os reservados pela Meta, em paralelo, com o template do WhatsApp
5. **Registra** no app o resultado de cada um (`report`): enviado (com o id da mensagem na Meta), falhou, tentar de novo ou não confirmado
6. Só voltam para a fila as mensagens que a Meta com certeza não recebeu (partial batch failure)

### Envio único

A fila SQS Standard pode entregar a mesma mensagem mais de uma vez: quando a lambda cai ou passa do tempo, a mensagem volta depois do visibility timeout. Antes da reserva, isso virava um segundo WhatsApp para o mesmo pai (e a Meta cobra cada um).

Agora a reserva é uma operação só no banco (de pendente para reservado). A segunda entrega encontra a reserva e sai da fila sem enviar.

Quando não dá para saber se a Meta recebeu (tempo esgotado ou conexão caída no meio), o envio fica reservado e **não** é repetido: é melhor um pai sem a mensagem, visível no banco como não confirmado, do que duas mensagens no celular dele.

| Resultado | Quando | No banco | Na fila |
|-----------|--------|----------|---------|
| `sent` | A Meta aceitou | `SENT`, `sent_at`, `provider_message_id` | Sai |
| `failed` | Erro definitivo (número inválido, template recusado, sem telefone) | `FAILED`, `error_code`, `error_message` | Sai |
| `retry` | 429, 5xx, limite de envio, token vencido, sem conexão antes de enviar, sem tempo na execução | Reserva desfeita, continua `PENDING`, com o erro | Volta (depois de 3 entregas, vai para a DLQ) |
| `unconfirmed` | A Meta não respondeu em 10 s, ou a conexão caiu no meio | Continua reservado e `PENDING`, `error_code` `TIMEOUT` ou `NETWORK` | Sai |

Se o app estiver fora do ar na reserva, nada é enviado e o lote volta para a fila.

## Tipos de notificação

| Tipo | Origem | Descrição |
|------|--------|-----------|
| `WHATSAPP_ANNOUNCEMENT` | Comunicação | Comunicados, boletos, avisos gerais |
| `WHATSAPP_ACTIVITY` | Agenda | Lições de casa e eventos escolares |

## Payload SQS esperado

```json
{
  "version": 1,
  "type": "WHATSAPP_ANNOUNCEMENT | WHATSAPP_ACTIVITY",
  "announcementId": "uuid",
  "schoolId": "uuid",
  "schoolName": "Nome da Escola",
  "createdById": "uuid",
  "recipientUserId": "uuid",
  "recipientPhone": "5511999999999",
  "audienceType": "CLASS | STUDENT",
  "classId": "uuid | null",
  "studentId": "uuid | null",
  "category": "COMUNICADOS | HOMEWORK | EVENT",
  "title": "Título",
  "content": "Conteúdo da mensagem",
  "allowReplies": false,
  "notifyViaWhatsapp": true,
  "createdAt": "2026-03-22T00:00:00.000Z"
}
```

## Variáveis de ambiente (configuradas na Lambda AWS)

| Variável | Descrição |
|----------|-----------|
| `WHATSAPP_TOKEN` | Token de acesso da WhatsApp Business API |
| `WHATSAPP_PHONE_NUMBER_ID` | ID do número de telefone no Meta Business |
| `WHATSAPP_TEMPLATE_MESSAGE` | Nome do template aprovado no Meta (ex: `novo_aviso_escola`) |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Idioma do template na Meta (default: `pt_BR`) |
| `WHATSAPP_GRAPH_VERSION` | Versão da Graph API (default: `v25.0`) |
| `WHATSAPP_TEST_TO` | Número de teste. Só substitui um `recipientPhone` ausente quando `WHATSAPP_ALLOW_TEST_FALLBACK=true` |
| `WHATSAPP_ALLOW_TEST_FALLBACK` | `true` liga o número de teste. **Nunca em produção.** Sem ele, responsável sem telefone não recebe WhatsApp |
| `WHATSAPP_DELIVERY_URL` | Rota de reserva e resultado no app: `https://<domínio do app>/api/internal/whatsapp` |
| `WHATSAPP_DELIVERY_SECRET` | Chave da rota (32 caracteres ou mais, `openssl rand -hex 32`). A mesma vai na Vercel, com o mesmo nome |

Sem `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_MESSAGE`, `WHATSAPP_DELIVERY_URL` ou `WHATSAPP_DELIVERY_SECRET`, a lambda não envia nada e devolve o lote para a fila (o log diz qual falta).

## Configuração na AWS

| Onde | Valor | Por quê |
|------|-------|---------|
| Lambda: Timeout | 60 s | A lambda guarda 25 s para registrar os resultados; com menos de 35 s, não envia nada |
| Lambda: Memory | 256 MB | |
| Fila `messagesQueue`: Visibility timeout | 6 min | Pelo menos 6 vezes o timeout da lambda (recomendação da AWS) |
| Fila `messagesQueue`: Dead-letter queue | `messagesQueue-dlq`, Maximum receives 3 | Uma mensagem que falha 3 vezes para de voltar |
| Fila `messagesQueue-dlq` | Standard, retenção de 14 dias | Para ver o que falhou e reenviar (Start DLQ redrive) |
| Gatilho SQS: Report batch item failures | Ligado | Sem ele, a resposta da lambda é ignorada e a fila apaga o lote inteiro |

## Template WhatsApp

Usa o template `novo_aviso_escola`, da conta de produção no WhatsApp Manager:

- **Categoria:** Utilidade
- **Idioma:** Português (Brasil), código `pt_BR`. Para outro idioma, mude `WHATSAPP_TEMPLATE_LANGUAGE`.
- **Variáveis do tipo nome:**
  - `{{school_name}}`: nome da escola
  - `{{title}}`: título do comunicado ou da atividade

Corpo:
```
Há um novo aviso de {{school_name}} para a sua família: "{{title}}".

Para ler o aviso completo e confirmar o recebimento, acesse a Central de Comunicação na plataforma Whatscool.
```

O WhatsApp leva só a escola e o título, e o texto completo fica na plataforma. Um template com o texto do comunicado numa variável livre foi reclassificado pela Meta como **Marketing**: custa cerca de 10 vezes mais por mensagem e a entrega tem limite por pessoa. Isso também diminui os dados pessoais que passam pelo WhatsApp.

Para atividades (`WHATSAPP_ACTIVITY`), o título vai com o tipo na frente, por exemplo `Lição de casa: Frações`. Comunicado sem título vai como `Novo comunicado`.

A Meta recusa parâmetro com quebra de linha, tabulação ou mais de 4 espaços seguidos. Por isso a lambda junta as linhas do título numa só, separadas por ` · `. O título é cortado em 120 caracteres e o nome da escola em 60, com `…`.

## Estrutura de arquivos

```
lambda/whatsapp-notifier/
  index.mjs                  ← Handler principal (lote SQS: reserva, envio, resultado)
  whatsappNotification.mjs   ← Envio WhatsApp (tentativas, timeout, classificação dos erros)
  entregas.mjs               ← Chamadas ao app (/api/internal/whatsapp)
  index.test.mjs             ← Testes (yarn test:lambda, rodam no CI)
  deploy.sh                  ← Script de deploy via AWS CLI
  README.md                  ← Esta documentação
```

## Deploy

Não há deploy automático: o CI só roda os testes. Uma mudança nesta pasta só chega à AWS quando alguém publica o código à mão, por um dos dois caminhos abaixo. A função, a role, a fila SQS e o gatilho foram criados à mão no console da AWS.

### Antes de publicar: confira o código que está rodando

Se alguém editou a função direto no console, publicar daqui apaga essa edição. No console da AWS, abra **Lambda → whatscool-whatsapp-dispatcher → Download → Download function code** e compare o `.zip` com esta pasta.

### Pelo console da AWS (sem AWS CLI)

1. Gere o pacote na raiz do repositório:
   ```bash
   zip -j whatscool-whatsapp-dispatcher.zip lambda/whatsapp-notifier/index.mjs lambda/whatsapp-notifier/whatsappNotification.mjs lambda/whatsapp-notifier/entregas.mjs
   ```
2. No console, abra **Lambda → whatscool-whatsapp-dispatcher → Code → Upload from → .zip file** e envie o arquivo.
3. Se mudou alguma configuração, atualize em **Configuration → Environment variables**.
4. Apague o `.zip` local.

### Pela AWS CLI (`deploy.sh`)

#### Pré-requisitos

- AWS CLI instalada e configurada (`aws configure`)
- Usuário IAM com permissão `lambda:UpdateFunctionCode` na função `whatscool-whatsapp-dispatcher`

#### Executar deploy

```bash
./lambda/whatsapp-notifier/deploy.sh
```

O script:
1. Zipa `index.mjs`, `whatsappNotification.mjs` e `entregas.mjs`
2. Faz upload via `aws lambda update-function-code`
3. Remove o zip após o deploy

#### Configuração

O nome da função e região podem ser customizados:

```bash
LAMBDA_FUNCTION_NAME=outra-funcao AWS_REGION=sa-east-1 ./lambda/whatsapp-notifier/deploy.sh
```

Valores padrão:
- **Function name**: `whatscool-whatsapp-dispatcher`
- **Region**: `us-east-1`

## Tratamento de erros

- **Tentativas na hora**: só para 429, 5xx e falha de conexão antes de a requisição sair. Até 3 tentativas, com espera de 0,5 s e 1 s
- **Timeout**: cada chamada à Meta tem 10 s. Tempo esgotado não é repetido (a Meta pode ter recebido)
- **Partial batch failure**: só as mensagens com resultado `retry` (e as inválidas) voltam para a fila
- **Registro do resultado**: duas tentativas no app. Se as duas falharem, o log `[ENTREGA] Resultado não registrado no app` traz o id da mensagem na Meta de cada envio
- **notifyViaWhatsapp=false**: mensagem é ignorada silenciosamente (não é retentada)

### Ordem de publicação

O app precisa estar com a rota no ar (deploy da Vercel com `WHATSAPP_DELIVERY_SECRET`) antes de a lambda nova subir. Se a lambda subir antes, a reserva falha, nada é enviado e as mensagens acabam na DLQ (dá para reenviar com Start DLQ redrive).

## Infra AWS

| Recurso | Nome/ARN |
|---------|----------|
| Lambda | `whatscool-whatsapp-dispatcher` |
| Runtime | `nodejs24.x` (arm64) |
| Região | `us-east-1` |
| IAM Role | `whatscool-whatsapp-dispatcher-role-lv89wvfz` |
| SQS Queue | Configurada via `SQS_WHATSAPP_QUEUE_URL` no app Next.js |
