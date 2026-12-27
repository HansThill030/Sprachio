# Desempenho e custos

Medido em 27/12/2026 em `sprach-cloudflare-staging`, no plano grátis. Nada foi contratado.

## Carga

Alunos inventados, todos do mesmo endereço de rede, chegam dentro de um minuto. Cada um entra, abre o início, salva o rascunho 4 vezes, grava uma atividade, abre o histórico e sai: 12 pedidos. Sem IA. Medido de um servidor do GitHub; do Brasil será mais lento.

| Alunos | Pedidos | Falhas | Login p50 / p95 | Ler p50 / p95 | Salvar p50 / p95 |
|---|---|---|---|---|---|
| 30 | 360 | 0 | 441 / 607 ms | 198 / 270 | 278 / 322 |
| 100 | 1.200 | 0 | 413 / 600 ms | 194 / 248 | 263 / 308 |
| 300 | 3.600 | 0 | 398 / 549 ms | 200 / 248 | 270 / 312 |
| 500, antes da correção | 5.846 | **116** | 410 / 514 ms | 210 / 281 | 278 / 343 |
| **500, depois** | 6.000 | **0** | 535 / 1.085 ms | 320 / 829 | 390 / 935 |

Com 500, o D1 respondeu "overloaded" durante cerca de 7 segundos. Esse comando nunca chegou a rodar, então o Worker agora espera e pede de novo. O pior pedido levou 5,5 s. **500 no mesmo minuto é perto do limite de um banco.** Quinhentos ao longo da manhã não é problema.

## CPU

| Pedido | CPU | De onde vem |
|---|---|---|
| Comum, sessão incluída | mediana 4 a 6 ms | Better Auth confere a assinatura e lê sessão e conta |
| Login | perto de 35 a 50 ms | quase tudo é a senha: PBKDF2 com 100.000 rodadas |

O peso do login é a proteção da senha, não a biblioteca. Reduzir as rodadas economizaria CPU e enfraqueceria as senhas; não foi feito. O que mudou sem tocar na criptografia: contadores de tentativa em menos idas ao banco, limpeza noturna em vez de a cada login, Worker posto ao lado do banco.

O plano grátis prevê 10 ms por pedido. A Cloudflare tolerou 1.430 logins no teste, mas isso não é garantia.

## Custo por mês

Hipótese, a trocar por uso real: 22 dias de aula, 2 atividades com IA por semana e 1 foto por mês, cerca de 570 neurônios por aluno. Preços: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [IA](https://developers.cloudflare.com/workers-ai/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [e-mail](https://developers.cloudflare.com/email-service/platform/pricing/).

| Alunos ativos | IA por dia | Grátis | Pago |
|---|---|---|---|
| 30 | 0,8 mil | US$ 0, folgado | US$ 5 |
| 100 | 2,6 mil | US$ 0 | US$ 5 |
| 300 | 7,8 mil | US$ 0, no limite da IA | US$ 5 |
| 500 | 13 mil | **não cabe** | cerca de US$ 6 |
| 1.000 | 26 mil | não cabe | cerca de US$ 9 |
| 5.000 | 130 mil | não cabe | cerca de US$ 34 |

Impostos e câmbio à parte. O que passa de 10 mil neurônios por dia custa US$ 0,011 por mil. Pedidos, CPU e banco ficam dentro do incluído em todas as linhas.

| | Grátis | Pago, mínimo de US$ 5 |
|---|---|---|
| CPU | 10 ms por pedido | até 30 s, padrão |
| IA | 10 mil neurônios por dia, depois **para**: perto de 160 atividades | continua, cobrada |
| Banco, escrita | 100 mil linhas por dia: perto de 3.500 visitas como a do teste | 50 milhões por mês |
| Voltar o banco no tempo | 7 dias | 30 dias |
| E-mail da própria Cloudflare | só para endereços verificados da conta | 3.000 por mês incluídos, para qualquer um |

**Leitura:** grátis serve para homologação e para um piloto com uma ou duas turmas. Para uma escola, o pago compra CPU garantida, IA que não para às 10h e e-mail, por US$ 5.

Ao passar para o pago, subir junto o teto próprio: `DAILY_NEURONS` em `src/ai.mjs` e o `CHECK` de `ai_neurons_day`, hoje 9.000. Definir também um alerta de gasto no painel.

## E-mail

| Opção | Grátis | Observação |
|---|---|---|
| **Cloudflare Email Sending** | incluído no Workers pago, 3.000 por mês | sem outro fornecedor; em beta; o código já aceita (ligação `EMAIL`) |
| **Brevo** | 300 por dia | melhor cota grátis; põe a marca dela; desligar o rastreio de cliques |
| Mailjet | 200 por dia, 6.000 por mês | |
| Resend | 100 por dia, 3.000 por mês | |
| MailerSend | 500 por mês | |

As cotas dos quatro últimos vêm de comparativos de 2026, não da página de cada um. Todas as opções exigem registros DNS, que são decisão do dono. **Se contratar o plano pago, Email Sending dispensa a Brevo.**
