# Cadastro e primeiro acesso

Como cada pessoa chega ao Whatscool e entra de novo depois. A escola convida, e não existe cadastro aberto.

| Quem | Como recebe o convite | Como entra |
|------|----------------------|------------|
| Secretaria | E-mail do admin da plataforma (mais WhatsApp, se tiver celular) | E-mail e senha |
| Professor(a) | E-mail da escola (mais WhatsApp, se tiver celular) | E-mail e senha |
| Responsável | WhatsApp (sem celular: e-mail) | Celular e código de 6 dígitos (sem senha) |

Aluno não tem login.

## Princípios

- **Nenhum link entra sozinho.** Mensagem de WhatsApp é encaminhada. O link do convite mostra a escola e o nome, mas o responsável ainda confirma o próprio contato com um código. A equipe cria a senha no link, que só funciona uma vez.
- **Responsável não tem senha.** O código chega pelo WhatsApp (ou por e-mail). Num aparelho novo, ele também confirma a data de nascimento de um filho. Só depois disso vê os nomes dos filhos.
- **Primeiro acesso registra o consentimento** (LGPD, art. 14): versão dos termos, canal e aceite do WhatsApp ficam em `consents`.
- **Implantação sem mensagens.** Enquanto `schools.onboarded_at` está vazio, nenhum aviso vai pelo WhatsApp e nenhum convite sai no cadastro. A secretaria revisa a lista em `/secretary/convites` e envia os convites da escola toda, o que conclui a implantação. Dá para começar por uma turma.
- **Um WhatsApp por número.** Pai e mãe com o mesmo celular recebem uma mensagem por aviso (`recipientsWithPhone` em `src/lib/aws/sqs.ts`).

## Fluxos

### Equipe

1. A conta é criada (admin cria a secretaria em `/admin/users`, a secretaria cria professores). Depois da implantação, o convite sai na hora; durante a implantação, vai no envio em lote.
2. O e-mail traz `/convite/<token>` (vale 7 dias). A pessoa vê o e-mail de login, cria a senha (mínimo 8 caracteres) e aceita os termos.
3. `POST /api/acesso/convite` grava a senha, ativa a conta e marca o convite como usado. A tela entra sozinha com `signIn("credentials")`.
4. Mesmo e-mail em duas escolas: depois de acertar a senha, a tela pede a escola (erro `ESCOLAS:[...]` do NextAuth).
5. Esqueceu a senha: `/esqueci-a-senha` manda um link de 1 hora para `/redefinir-senha/<token>`. A resposta é sempre a mesma, exista a conta ou não. A senha nova derruba as sessões abertas.

### Responsável

1. A secretaria cadastra o aluno com a data de nascimento (obrigatória) e o celular do responsável. E-mail é opcional.
2. Irmãos: mesmo celular e mesmo nome, ou mesmo e-mail, reaproveitam o responsável já cadastrado na escola.
3. O WhatsApp `convite_whatscool` traz o botão para `/convite/<token>`. A tela mostra a escola e o contato mascarado, e o botão "Receber código".
4. Código (`POST /api/acesso/codigo`): vale 10 minutos e 5 tentativas. Limites: 1 por minuto e 5 por hora por destino, 100 por hora por IP (operadoras e o Wi-Fi da escola põem muita gente no mesmo IP). Destino sem conta recebe um `pedidoId` falso e nenhuma mensagem: a resposta não revela quem está cadastrado.
5. Conferência (`POST /api/acesso/codigo/verificar`): devolve um ticket de 15 minutos e as contas daquele contato. São várias quando o celular está em duas escolas, ou quando é compartilhado.
6. Entrada (`signIn("codigo")`): pede a conta escolhida, a data de nascimento de um filho (aparelho novo, 3 tentativas por ticket) e o aceite dos termos (primeiro acesso). O aparelho fica marcado pelo cookie `wsc_aparelho` (400 dias) em `known_devices`.
7. Nas outras vezes, a entrada é pela aba "Sou responsável" da tela de login, com o celular ou o e-mail.

### Troca de celular

- **Pelo responsável** (`/parents/conta`): o código vai para o número novo. Confirmado, o número muda em todas as contas dele (mesmo celular antigo e mesmo nome, em qualquer escola). O número antigo recebe o aviso `aviso_troca_numero`.
- **Pela escola** (cadastro do aluno): fica registrado em `phone_changes`, as sessões caem (`sessionVersion`), o número antigo recebe o aviso e o novo recebe um convite (depois da implantação).
- **E-mail de professor trocado:** o endereço antigo recebe um aviso; se a pessoa ainda não entrou, o novo recebe o convite.

## Sessão

- JWT do NextAuth, 90 dias para responsáveis e 30 para a equipe.
- A cada requisição, o `jwt` callback confere no banco se a conta existe, está ativa e se `users.session_version` é a do token. Senha nova ou celular trocado pela escola incrementam a versão e derrubam as outras sessões.
- Login com senha: 10 erros por e-mail ou 50 por IP em 15 minutos bloqueiam (tabela `login_attempts`).

## Dados

| Tabela | Para quê |
|--------|----------|
| `auth_tokens` | Convites (7 dias) e links de senha nova (1 hora). Só o sha256 do token. Guarda os canais, a hora do envio e o erro. |
| `login_codes` | Códigos de entrada e de troca de celular. O código é guardado como HMAC (`NEXTAUTH_SECRET` + destino). |
| `consents` | Aceite dos termos: versão (`src/lib/acesso/termos.ts`), canal e opt-in do WhatsApp. |
| `known_devices` | Aparelhos onde o responsável já confirmou a data de nascimento. |
| `phone_changes` | Histórico de trocas de celular (`SELF` ou `SCHOOL`). |
| `login_attempts` | Limites de tentativa (as linhas com mais de 24 horas são apagadas aos poucos). |
| `users` | `phone_verified_at`, `last_login_at`, `session_version`, `email_bounced_at`. |
| `schools` | `onboarded_at` (a migration marca as escolas que já existiam como implantadas). |

## Envio das mensagens

- **E-mail:** Resend (`src/lib/email`), com os modelos em React Email (`src/emails`). O webhook `POST /api/webhooks/email` (assinatura Svix) marca `email_bounced_at` quando o e-mail volta ou vira reclamação. O painel de convites avisa a secretaria, e o convite deixa de ir para esse e-mail.
- **WhatsApp:** os convites, códigos e avisos de troca saem direto da Graph API (`src/lib/whatsapp/meta.ts`), sem passar pela fila do SQS, porque a pessoa está esperando na tela. Os avisos da escola continuam pela fila e pela Lambda.
- **Logs:** o app nunca escreve token, código ou contato no log. O token do convite e do link de senha nova vai no caminho da URL, então aparece no log de requisições da hospedagem. O risco é baixo: o link funciona uma vez e vence (7 dias o convite, 1 hora a senha nova), e o do responsável não entra sem o código.
- **Desenvolvimento e e2e:** sem `RESEND_API_KEY` ou sem `WHATSAPP_TOKEN`, a mensagem (com o link ou o código) vai para um arquivo JSON em `AUTH_OUTBOX_DIR`. Isso nunca acontece na Vercel. Nada disso vai para o log.

### Templates da Meta (pt_BR)

| Nome | Categoria | Conteúdo |
|------|-----------|----------|
| `convite_whatscool` | Utility | "Olá, {{person_name}}! A {{school_name}} convidou você para o Whatscool, onde chegam os avisos, lições e eventos da escola. Toque no botão abaixo para entrar." Botão "Visitar site" com URL dinâmica `https://<app>/convite/{{1}}`. |
| `codigo_acesso` | Authentication | Texto fixo da Meta, botão de copiar código, validade de 10 minutos. |
| `aviso_troca_numero` | Utility | "O celular usado para entrar no Whatscool da {{school_name}} foi trocado. Se não foi você, fale com a secretaria da escola." |

### Variáveis de ambiente

| Variável | Onde | Para quê |
|----------|------|----------|
| `RESEND_API_KEY`, `EMAIL_FROM` | Vercel | Envio de e-mail (`EMAIL_FROM` no domínio verificado no Resend) |
| `RESEND_WEBHOOK_SECRET` | Vercel | Assinatura do webhook de e-mail |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Vercel | Os mesmos da Lambda |
| `WHATSAPP_GRAPH_VERSION` | Vercel (opcional) | Padrão `v25.0` |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Vercel (opcional) | Padrão `pt_BR` |
| `WHATSAPP_TEMPLATE_INVITE`, `_LOGIN_CODE`, `_PHONE_CHANGED` | Vercel (opcional) | Padrões `convite_whatscool`, `codigo_acesso`, `aviso_troca_numero` |
| `APP_URL` | Vercel | Endereço público usado nos links (sem ela, vale `NEXTAUTH_URL`) |
| `AUTH_OUTBOX_DIR` | Só local e e2e | Pasta da caixa de saída de desenvolvimento |

## Onde está o código

- Regras: `src/lib/services/convite.service.ts`, `acesso.service.ts`, `senha.service.ts`, `celular.service.ts`, `implantacao.service.ts`
- Apoio: `src/lib/acesso/` (tokens, destinos, limites, aparelho, caixa de saída)
- Login: `src/lib/auth.ts` (provedores `credentials` e `codigo`)
- Telas: `src/app/(auth)/` (login, convite, esqueci a senha, redefinir senha), `src/app/(publico)/` (termos, privacidade), `/secretary/convites`, `/parents/conta`
