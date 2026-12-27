# Pendências

27/12/2026. **D** = depende do dono. **T** = técnica, posso fazer quando autorizada. "Antes de" diz o que cada uma trava.

## Autenticação

| | Pendência | Quem | Antes de |
|---|---|---|---|
| A1 | Credenciais Google; botão escondido até lá | D | abrir login Google |
| A2 | Escolher e-mail (Brevo ou Cloudflare) e aprovar os registros DNS; cadastro e recuperação fechados até lá | D | abrir a alunos |
| A3 | Desligar o rastreio de cliques do serviço de e-mail | D | ligar o e-mail |
| A4 | Uma pessoa entrar com o Turnstile ligado, num iPhone de verdade | D | abrir a alunos |
| A5 | Primeiro acesso do professor cadastra o segundo fator só com a senha: confirmar por e-mail antes | T | abrir a professores; precisa de A2 |
| A6 | Reservar parte da cota de e-mail para recuperar senha | T | abrir a uma escola |
| A7 | Avisar o dono sobre muitas tentativas de segundo fator | T | abrir a uma escola |
| A8 | Senha com 100.000 rodadas, máximo do Workers; a OWASP pede 600.000 | aceitar ou rever | migração |
| A9 | Rever o acesso do professor na produção; detalhes no relatório do dono | T, com acesso ao Supabase | logo |

## Privacidade

| | Pendência | Quem | Antes de |
|---|---|---|---|
| P1 | Enviar a carta à Cloudflare | D | dados de menores na IA |
| P2 | Advogado: LGPD, ECA Digital, RGPD, AI Act, papéis entre escola e Sprachio | D | dados reais |
| P3 | Relatório de impacto e avaliação de risco da IA, por escrito | D com T | dados reais |
| P4 | Região do banco. Recomendação: Europa. Só dá para escolher na criação | D | criar o banco definitivo |
| P5 | Quem autoriza alunos menores, e como conferir idade | D | abrir a alunos |
| P6 | Prazos de guarda; hoje nada é apagado por idade | D, depois T | abrir a alunos |
| P7 | Texto final da página de privacidade | D, depois T | abrir a alunos |
| P8 | Direito de uso dos modelos DSD | D | importar simulados |

## IA

A escolha definitiva corre em separado. Nada aqui a decide.

| | Pendência | Quem | Antes de |
|---|---|---|---|
| I1 | Escolher fornecedor e modelo. Dados em AI_QUALITY.md e COSTS.md | D | abrir a alunos |
| I2 | Produção usa Gemini, cujos termos proíbem aplicativo para menores. Pausa reversível preparada, não publicada | D | **já** |
| I3 | O que quer dizer `-external` no nome do modelo atual | carta, P1 | dados reais |
| I4 | Comparar com professores de alemão e com folhas escritas por pessoas, com autorização | D com T | confiar na correção |
| I5 | A pontuação varia; nunca usar como nota | regra permanente | sempre |
| I6 | Fotos e nomes vão ao modelo | D, com P2 | dados reais |
| I7 | A prática monta o pedido à IA no navegador; levar ao servidor | T | escolha I1 |

## Infraestrutura

| | Pendência | Quem | Antes de |
|---|---|---|---|
| N1 | Workers pago, US$ 5 por mês | D | uma escola inteira |
| N2 | Junto com N1, subir os tetos de IA e pôr alerta de gasto | T | N1 |
| N3 | `main` está atrás da produção; decidir a branch oficial | D | a próxima publicação |
| N4 | Repositório público e prévia da Vercel a cada envio: manter ou fechar | D | dados reais |
| N5 | Rodar a ferramenta de migração contra uma cópia do Supabase | D autoriza, T | migração |
| N6 | Medir o tempo de resposta a partir do Brasil | T, com ajuda do dono | escolher a região |
| N7 | 500 pessoas no mesmo minuto é perto do limite de um banco | T, se crescer | várias escolas |
| N8 | Auditoria humana externa e leitor de tela com uma pessoa | D | abrir ao público |
