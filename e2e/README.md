# Testes E2E (Playwright)

Os testes abrem o app como cada persona (admin, secretaria, professora e responsáveis) e seguem os fluxos de ponta a ponta. Qualquer erro de JavaScript na página, resposta 5xx ou aviso do console de diálogo sem título ou de hidratação reprova o teste.

A suíte cria comunicados, alunos e contas, por isso **só roda contra banco local**: `playwright.config.ts` recusa qualquer `E2E_DATABASE_URL` fora de `localhost`. O app de teste sobe com SQS, AWS e Anthropic vazios, então nenhum WhatsApp é enviado e nenhuma chamada de IA é feita.

## Rodar na sua máquina

1. Suba um banco local separado do de desenvolvimento:

   ```bash
   npx prisma dev --name whatschool-e2e --detach
   ```

   O comando imprime a URL do banco (`postgres://postgres:postgres@localhost:<porta>/template1?sslmode=disable`).

2. Aplique as migrations e os seeds nesse banco:

   ```bash
   export DATABASE_URL='<url do passo 1>'
   yarn prisma migrate deploy && yarn db:seed && yarn db:seed:demo
   ```

3. Rode a suíte (o Playwright sobe o `next dev` na porta 3100):

   ```bash
   yarn playwright install chromium   # só na primeira vez
   E2E_DATABASE_URL='<url do passo 1>' yarn test:e2e
   ```

Para assistir um fluxo no navegador, rode só o arquivo dele com `--headed` e `E2E_SLOWMO` (milissegundos entre cada ação): `E2E_SLOWMO=400 E2E_DATABASE_URL='<url>' yarn playwright test e2e/auth.setup.ts e2e/cadastro.spec.ts --headed`.

O relatório fica em `playwright-report/` (`yarn playwright show-report`) e a saída do app de teste em `e2e/.logs/servidor.log`; o teste de cadastro lê esse arquivo para garantir que nenhum e-mail ou token de ativação vai para o log. Para usar um app que já está rodando num banco local, troque `E2E_DATABASE_URL` por `E2E_BASE_URL=http://localhost:<porta>`.

A suíte pode rodar várias vezes no mesmo banco: os títulos e e-mails criados levam um sufixo único.

Fora do Playwright, o CI também roda `yarn test:lambda` (lambda do WhatsApp) e `yarn test:unit` (arquivos `src/**/*.test.ts`, com `node --test`). Os testes de unidade não precisam de banco nem do app rodando. O do gerador de lição monta os erros da Anthropic pelo próprio SDK, sem chamar a API.

## Organização

| Arquivo | O que cobre |
| --- | --- |
| `auth.setup.ts` | Login de cada persona, reaproveitado pelos outros testes |
| `comunicacao.spec.ts` | Comunicado para a escola e para a turma, confirmação de leitura, resposta do responsável, conversa direta, a lista do widget de mensagens e a contagem de mensagens de WhatsApp antes de publicar |
| `atividades.spec.ts` | Lição criada pelo calendário e vista no feed do responsável (de qual filho é cada item, data do evento), regressão do item 7 (recado do tipo NOTE) e o aviso do gerador de lição quando falta a chave da IA |
| `cadastro.spec.ts` | Cadastro de aluno com responsável e ativação da conta, e os campos marcados quando faltam dados |
| `permissoes.spec.ts` | O que a API recusa para cada papel (comunicados, cadastros, escolas, contas) e o redirecionamento entre áreas |
| `navegacao.spec.ts` | Todas as telas do menu de cada persona, os painéis com dados reais e sem links quebrados, os contadores do menu (não lidos e convites), o menu lateral recolhível e, no celular, a barra inferior do responsável e da professora e o menu em gaveta da secretaria |
| `uso-ia.spec.ts` | Cota de IA: o admin zera a cota e desliga a IA de uma escola, a equipe é bloqueada antes de chamar a IA, e a secretaria vê o uso em usos, sem custo |
| `feed-api.spec.ts` | API do feed da escola: o feed do responsável com paginação por cursor, reação (dar, trocar, tirar), confirmação de presença por filho e o 403 para filho de outra família, o lado da escola (interações, exportação em CSV, lembrete), o 403 da professora em turma de outra e o "precisa de você" com o ciente pendente |
| `interacoes.spec.ts` | Interações no lado da escola: reações e presença escolhidas ao publicar (comunicado e evento da professora, com o prazo recusado na tela), o painel com os números, por aluno e quem reagiu, a exportação da lista em CSV, o lembrete de presença com confirmação e o Acompanhamento (números dos posts, filtro por turma, só as turmas da professora) |
| `feed.spec.ts` | Feed do responsável (Início): "Precisa de você" e o ciente que sai dele, reagir, trocar e tirar a reação, leitura ao ver o post, presença de um filho com número de pessoas, rolagem contínua, a página do post pelo link (também sem login, voltando ao post depois de entrar), o redirecionamento da antiga agenda e o feed no celular |
| `admin.spec.ts` | O admin da plataforma cria o acesso da secretaria de uma escola, e ela ativa a conta |
| `sessao.spec.ts` | "Sair" encerra a sessão, o sino mostra os não lidos de verdade, e as contas de demonstração da tela de login (só em desenvolvimento) |

Bug conhecido ainda aberto vira um teste com `test.fail()` e o número do item do QA. Quando o bug for corrigido, o teste passa a acusar "passou inesperadamente": é a hora de tirar o `test.fail()`.
