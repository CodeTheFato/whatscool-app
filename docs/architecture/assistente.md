# Assistente de IA

Painel lateral, aberto pelo botão **Assistente** no cabeçalho, onde a equipe da escola faz perguntas sobre os dados do Whatscool em linguagem natural.

## Primeira fase: só consultas, só a equipe

- **Quem usa:** secretaria e professores (`SECRETARY`, `TEACHER`; a API também aceita `ADMIN`). Responsáveis e alunos ficam para depois.
- **O que faz:** responde sobre turmas, alunos, comunicados (quem leu e quem confirmou) e atividades (lições, recados e eventos). Não cria, não altera e não envia nada.

## Como funciona

| Parte | Arquivo |
|-------|---------|
| Painel (tela) | `src/components/assistant/AssistenteDaEscola.tsx` |
| Rota | `src/app/api/assistant/route.ts` (`GET`: se está configurado; `POST`: pergunta) |
| Conversa com a IA | `src/lib/services/assistant.service.ts` |
| Ferramentas de consulta | `src/lib/assistant/ferramentas.ts` |
| Histórico e instruções | `src/lib/assistant/conversa.ts` |
| Datas e buscas | `src/lib/assistant/formato.ts` |

O serviço usa o tool runner do SDK da Anthropic (`client.beta.messages.toolRunner`): a IA escolhe as ferramentas, o SDK executa e devolve os resultados, até a resposta final.

**Permissões:** cada ferramenta chama os mesmos serviços e queries das telas, com o usuário da sessão. A professora vê só as turmas dela, os comunicados que ela já vê no app e as atividades que criou; a secretaria vê a escola toda. A IA não tem acesso ao banco além disso.

**Dados que vão para a IA:** nomes, turmas, parentesco, títulos e trechos de comunicados e atividades, contagens de leitura. Não vão e-mail, telefone, CPF, dados de saúde nem IDs internos (exceto o id do comunicado, que a ferramenta de pendências usa).

**Conversa:** fica na tela, guardada no `sessionStorage` da aba e separada por usuário; sair da conta apaga. O servidor não guarda nada. A cada pergunta, o app manda as últimas 12 mensagens.

## Custo

| Controle | Valor |
|----------|-------|
| Modelo padrão | `claude-haiku-5-5` (o mais barato); `ASSISTENTE_MODELO` troca sem mexer no código |
| Resposta máxima | 2048 tokens |
| Chamadas por pergunta | até 6 (cada ida às ferramentas é uma chamada) |
| Pergunta | até 1000 caracteres |
| Histórico enviado | últimas 12 mensagens; respostas anteriores até 6000 caracteres (cortá-las mais curto fazia a IA "corrigir" erros que não cometeu) |
| Resultado das ferramentas | listas cortadas (40 alunos, 30 atividades, 60 nomes) e textos resumidos |

Cada pergunta é registrada com tokens e custo, e desconta 1 uso da cota mensal da escola. Com a cota esgotada ou a IA desligada para a escola, o pedido é recusado antes de chamar a IA. Medido no teste real de 12/12/2026: cerca de US$ 0,0013 por pergunta. Regras, telas e log em `docs/architecture/uso-de-ia.md`.

## Variáveis de ambiente

| Variável | Uso |
|----------|-----|
| `ANTHROPIC_API_KEY` | A mesma do gerador de lição. Sem ela, o painel avisa que o assistente não está configurado. |
| `ASSISTENTE_MODELO` | Opcional. Modelo da Anthropic usado pelo assistente. |

## Testes

- `yarn test:unit`: datas no fuso da escola, buscas sem acento, histórico e instruções (`src/lib/assistant/assistente.test.ts`).
- `e2e/assistente.spec.ts`: quem vê o painel, aviso sem chave de IA, recusa para responsáveis e validação da API. O app de teste sobe sem chave da Anthropic, então nenhum teste chama a IA de verdade.
