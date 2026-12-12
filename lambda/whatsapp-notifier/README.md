# WhatsApp Notifier Lambda

Lambda responsável por enviar notificações via WhatsApp para os responsáveis dos alunos. Consome mensagens de uma fila SQS e dispara via WhatsApp Business API (Meta Graph API).

## Arquitetura

```
Next.js App → SQS Queue → Lambda (esta) → WhatsApp Business API → Responsável
```

1. A aplicação (AnnouncementService / AgendaService) publica jobs na fila SQS
2. A Lambda é acionada automaticamente pelo trigger SQS
3. Para cada mensagem, envia uma notificação usando um template do WhatsApp
4. Mensagens com falha são retornadas para reprocessamento (partial batch failure)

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
  index.mjs                  ← Handler principal (processamento SQS)
  whatsappNotification.mjs   ← Envio WhatsApp (retry, timeout, error handling)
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
   zip -j whatscool-whatsapp-dispatcher.zip lambda/whatsapp-notifier/index.mjs lambda/whatsapp-notifier/whatsappNotification.mjs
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
1. Zipa `index.mjs` e `whatsappNotification.mjs`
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

- **Retry automático**: chamadas à API do WhatsApp têm até 3 tentativas com backoff (500ms, 1s, 1.5s)
- **Timeout**: cada chamada tem timeout de 10 segundos
- **Partial batch failure**: mensagens que falham são retornadas para a fila SQS reprocessar
- **notifyViaWhatsapp=false**: mensagem é ignorada silenciosamente (não é retentada)

## Infra AWS

| Recurso | Nome/ARN |
|---------|----------|
| Lambda | `whatscool-whatsapp-dispatcher` |
| Runtime | `nodejs24.x` (arm64) |
| Região | `us-east-1` |
| IAM Role | `whatscool-whatsapp-dispatcher-role-lv89wvfz` |
| SQS Queue | Configurada via `SQS_WHATSAPP_QUEUE_URL` no app Next.js |
