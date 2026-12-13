# Uso de IA: registro, cota e custo

Cada pedido à IA (pergunta ao assistente, lição gerada) é registrado. A escola tem uma cota mensal em **usos**, o admin da plataforma acompanha o custo e muda a cota, e a secretaria vê quanto a escola usou.

## Regras

| Regra | Valor | Onde muda |
|-------|-------|-----------|
| Pergunta ao assistente | 1 uso | `USOS_POR_RECURSO` em `src/lib/uso-ia/regras.ts` |
| Lição gerada | 20 usos (provisório, ver abaixo) | idem |
| Cota mensal de uma escola nova | 2.000 usos | default da coluna `schools.ai_monthly_limit` (e `PADROES`) |
| Limite por pessoa | 100 usos por dia | `PADROES.limiteDiarioPorPessoa` |
| Alerta no painel do admin | a partir de 80% da cota | `PADROES.alertaEmPorcentagem` |
| Aviso para a equipe ("restam N usos") | a partir de 90% da cota | `PADROES.avisoEmPorcentagem` |
| Cotação do dólar no painel do admin | R$ 6,00 | variável de ambiente `IA_COTACAO_DOLAR` |

- **O mês da cota** começa no dia 1 à meia-noite, no fuso da escola (`schools.timezone`). O que sobra não acumula.
- **Pedido que falhou** (erro da IA, recusa, resposta incompleta, assistente que não terminou a consulta) fica registrado com o custo, mas com 0 usos: não desconta da escola. No limite do dia da pessoa ele conta 1, para ninguém repetir pedidos que falham sem limite.
- **A lição não passa** quando restam menos usos que o peso dela (por exemplo, 15 restantes e a lição usa 20).
- **Duas pessoas ao mesmo tempo** no último uso podem passar um pouco da cota: a conferência e o registro não são uma transação. A diferença é de poucos usos.

### Peso da lição

Medido em 13/12/2026: uma lição com o Opus 5.5 custou US$ 0,0195 (616 tokens de entrada, 851 de saída com o raciocínio). Uma pergunta ao assistente com o Haiku 5.5 custa em média US$ 0,0013. A lição sai por cerca de 15 perguntas; o peso 20 deixa folga até haver mais medições.

## Fluxo de um pedido

1. **Antes de chamar a IA**, `AiUsageService.conferir` olha se a IA está ligada para a escola, se a escola ainda tem usos no mês e se a pessoa não passou do limite do dia. Bloqueado, responde 403 (IA desligada) ou 429 (cota ou limite do dia) com a mensagem para a pessoa, e a IA não é chamada: o pedido não custa nada.
2. **Depois**, `AiUsageService.registrar` grava uma linha em `ai_usages` com escola, pessoa, recurso, modelo, chamadas, tokens (entrada, saída e cache), custo em dólar e usos. Uma falha ao gravar não derruba a resposta que a pessoa já recebeu.
3. **O texto da pergunta não é guardado.** Só números.

O log de cada pedido: `[uso-ia] recurso=… papel=… modelo=… chamadas=… tokens_entrada=… tokens_saida=… cache_lido=… cache_gravado=… custo_usd=… usos=…`.

## Custo

`custoDaChamada` usa a tabela oficial de preços (https://platform.claude.com/docs/en/about-claude/pricing), em dólar por milhão de tokens:

| Modelo | Entrada | Saída | Escrita de cache (5 min) | Leitura de cache |
|--------|---------|-------|--------------------------|------------------|
| `claude-haiku-5-5` (prompt até 100 mil tokens) | 0,10 | 0,50 | 0,125 | 0,01 |
| `claude-haiku-5-5` (prompt acima de 100 mil tokens) | 0,50 | 2,50 | 0,625 | 0,05 |
| `claude-sonnet-5-5` | 2 | 10 | 2,50 | 0,10 |
| `claude-opus-5-5` | 4 | 20 | 5 | 0,20 |

Modelo fora da tabela é calculado com o preço do Opus, para o custo nunca aparecer menor do que é. **Ao trocar de modelo ou quando a Anthropic mudar os preços, atualize `PRECOS`.** O custo é uma estimativa do app; a fatura oficial está no Console da Anthropic, que também tem o limite de gasto mensal (a última trava, para o caso de algo escapar da cota).

## Telas

| Tela | Quem | O que mostra |
|------|------|--------------|
| `/admin/ia` | Admin da plataforma | Custo do mês em dólar e em reais, usos, pedidos, escolas perto do limite, e uma linha por escola com usos contra a cota |
| `/admin/ia/[id]` | Admin da plataforma | Liga/desliga e cota da escola, uso por recurso, por pessoa, por dia e nos últimos meses, com custo |
| `/admin/schools/[id]` | Admin da plataforma | Quadro "Inteligência artificial": liga/desliga e cota |
| `/secretary/ia` | Secretaria | Usos contra a cota, por recurso, por pessoa e nos últimos meses. Sem dólar |
| Painel do assistente e gerador de lição | Equipe | O motivo do bloqueio antes de a pessoa digitar, e "restam N usos" a partir de 90% |

## Arquivos

| Parte | Arquivo |
|-------|---------|
| Tabela e campos da escola | `prisma/schema/ai.prisma`, `prisma/schema/school.prisma` (`aiEnabled`, `aiMonthlyLimit`) |
| Migration (com RLS na tabela nova) | `prisma/migrations/20261213120000_ai_usage` |
| Regras puras (preços, pesos, datas, limites) | `src/lib/uso-ia/regras.ts` (testes em `regras.test.ts`) |
| Conferir e registrar | `src/lib/services/ai-usage.service.ts` |
| Relatórios | `src/lib/queries/uso-ia.ts` |
| Configuração pelo admin | `src/app/api/schools/[id]/ia/route.ts` (`GET` e `PATCH`, só `ADMIN`) |
| Telas | `src/app/(dashboard)/admin/ia`, `src/app/(dashboard)/secretary/ia`, `src/components/uso-ia` |
