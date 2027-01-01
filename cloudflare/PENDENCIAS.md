# Pendências

31/12/2026. **D** = depende do dono. **T** = técnica, posso fazer quando autorizada. "Antes de" diz o que cada uma trava.

## Autenticação

| | Pendência | Quem | Antes de |
|---|---|---|---|
| A1 | Chaves do Google postas pelo dono em 01/01 (versão 59): o botão aparece na entrada. Falta uma pessoa convidada entrar com o Google de verdade | D | abrir login Google |
| A2 | **Feito em 31/12, conferido pelo dono na caixa dele:** convite, senha nova e aviso de senha trocada. Falta olhar os e-mails em Gmail, Outlook e iPhone, claro e escuro | D | abrir a alunos |
| A10 | **Feito pelo dono em 01/01:** `ALERT_EMAIL` já é segredo no Worker, desde a versão 59 | — | — |
| A11 | Teste do aviso ao dono: pronto no ramo `preparo/v55`, não publicado. Roteiro no DEPLOYMENT.md, "Testar o aviso ao dono" | T publica; D aperta o botão e vê a caixa | abrir a alunos |
| A3 | Desligar o rastreio de cliques do serviço de e-mail | D | ligar o e-mail |
| A5 | Segundo administrador: escolher a pessoa. O operador cria com `scripts/invite.mjs`, testado | D | abrir a alunos |
| A4 | Uma pessoa entrar com o Turnstile ligado, num iPhone de verdade, e seguir o roteiro de validação que o dono tem | D | abrir a alunos |
| A8 | Senha com 100.000 rodadas, máximo do Workers; a OWASP pede 600.000 | aceitar ou rever | migração |
| A9 | Rever o acesso do professor na produção; detalhes no relatório do dono | T, com acesso ao Supabase | logo |

## Versão 60

| | Pendência | Quem | Antes de |
|---|---|---|---|
| V1 | **Feito em 01/01:** versão 60 na homologação | — | — |
| V2 | Conferir a candidata contra o relatório completo da auditoria da 53, que não chegou a quem programou | D envia, T confere | fechar a auditoria |
| V3 | Por quanto tempo guardar o rascunho de uma tarefa que não existe mais. Hoje fica até a pessoa apagar | D, com P2 | dados reais |
| E1 | Etapa 1, base de instituições: pronta no ramo `preparo/etapa-1`, **não publicada**. Nenhuma tela muda | D autoriza | etapa 2 |
| E2 | Ordem para publicar: primeiro `preparo/v60-estabilizacao`, depois a etapa 1. A primeira é o ponto de volta da segunda | T com D | publicar a etapa 1 |
| V4 | **Consertado, não publicado** (`preparo/v60-estabilizacao`): a página travava em "Carregando…" quando os arquivos de duas versões se misturavam. Agora abre de novo sozinha, uma vez; se não bastar, diz e dá o botão | T | próxima versão |
| V6 | **Consertado, não publicado:** a seta de voltar saía da aplicação em todas as telas, não só na Conta | T | próxima versão |
| V7 | **Consertado, não publicado:** botão dos e-mails no Outlook clássico. São 14 modelos, 9 têm botão. Falta ver num Outlook de verdade | T, depois D | próxima versão |
| V5 | Repetir à mão, na próxima versão, os testes 1 a 6 do dono: rodaram na 59 (TEST_REPORT, 01/01). E entrar com Google uma vez na versão no ar | D | fechar a homologação |

## Desenho

| | Pendência | Quem | Antes de |
|---|---|---|---|
| D1 | Importar e abrir no Penpot o arquivo do design system com a página "5 — Identidade C3". Feito e conferido fora do Penpot; nenhuma sessão estava ligada | D | usar o arquivo como oficial |

## Privacidade

| | Pendência | Quem | Antes de |
|---|---|---|---|
| P1 | Enviar a carta à Cloudflare | D | dados de menores na IA |
| P2 | Advogado: LGPD, ECA Digital, RGPD, AI Act, papéis entre escola e Sprachio | D | dados reais |
| P3 | Relatório de impacto e avaliação de risco da IA, por escrito | D com T | dados reais |
| P4 | Região do banco. O banco definitivo está criado na União Europeia, **vazio**, e pode ser refeito em outro lugar até a importação. Confirmar | D | importar |
| P5 | Quem autoriza alunos menores, e como conferir idade | D | abrir a alunos |
| P6 | Prazos de guarda; hoje nada é apagado por idade | D, depois T | abrir a alunos |
| P7 | Texto final da página de privacidade | D, depois T | abrir a alunos |
| P8 | Direito de uso dos modelos DSD | D | importar simulados |

## IA

A escolha definitiva corre em separado. Nada aqui a decide.

| | Pendência | Quem | Antes de |
|---|---|---|---|
| I1 | Escolher fornecedor e modelo. Dados em AI_QUALITY.md e COSTS.md | D | abrir a alunos |
| I2 | O Gemini da produção está em pausa desde 29/12. Só religa com o sim do dono | D | escolha I1 |
| I3 | O que quer dizer `-external` no nome do modelo atual | carta, P1 | dados reais |
| I4 | Comparar com professores de alemão e com folhas escritas por pessoas, com autorização | D com T | confiar na correção |
| I5 | A pontuação varia; nunca usar como nota | regra permanente | sempre |
| I8 | Feito em 30/12: Gemma real provado nas sugestões de treino, na leitura de uma folha e na correção escolar; segundo pedido automático ligado. Falta: a qualidade, julgada por um professor de alemão, e o caminho inteiro com login no site publicado | T | contar com a IA |
| I9 | Professor de alemão rever os 30 enunciados, os 6 simulados e as listas de conferência. As 23 perguntas: `node test/qa/pedagogia.mjs --lista`. Nada disso está aprovado | D | abrir a alunos |
| I6 | Fotos e nomes vão ao modelo | D, com P2 | dados reais |

## Infraestrutura

| | Pendência | Quem | Antes de |
|---|---|---|---|
| N1 | Workers pago, US$ 5 por mês | D | uma escola inteira |
| N2 | Junto com N1, subir os tetos de IA. Os alertas de gasto e de cota já existem: COSTS.md | T | N1 |
| N3 | `main` está atrás da produção; decidir a branch oficial | D | a próxima publicação |
| N4 | Repositório público e prévia da Vercel a cada envio: manter ou fechar | D | dados reais |
| N5 | Rodar a ferramenta de migração contra o Supabase. Ensaiada no D1 definitivo com dados inventados do mesmo tamanho; contagens reais conferidas, nada fora das regras | D autoriza e tem a senha do banco | migração |
| N9 | Escrever `web/responsavel.txt`, quem responde pelos dados. Sem ele o site definitivo não é gerado, de propósito | D, com P2 | publicar o definitivo |
| N10 | Publicação pelo GitHub (`publicar.yml`): automática na homologação depois dos testes verdes; falta criar o token da Cloudflare, guardar no ambiente `homologacao` e pôr a variável `PUBLICAR_HOMOLOGACAO` em `sim`; depois em `producao`, com revisor obrigatório | D | publicar sem o Claude |
| N6 | Medir o tempo de resposta a partir do Brasil | T, com ajuda do dono | escolher a região |
| N7 | 500 pessoas no mesmo minuto é perto do limite de um banco | T, se crescer | várias escolas |
| N8 | Auditoria humana externa e leitor de tela com uma pessoa | D | abrir ao público |
