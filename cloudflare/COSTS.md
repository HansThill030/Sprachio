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

Ao passar para o pago, subir junto o teto próprio: `DAILY_NEURONS` em `src/ai.mjs` e o `CHECK` de `ai_neurons_day`, hoje 9.000. Os alertas abaixo já existem.

## Limites e alertas, 30/12/2026

**O que impede.** A conta está no Workers grátis: a IA para em 10.000 neurons por dia e não cobra. Dentro disso, o site tem tetos próprios, reservados antes de cada pedido:

| | Homologação | Sem a variável |
|---|---|---|
| Site inteiro, por dia | **0: IA desligada** desde 01/01/2027 (era 3.000), 400 pedidos | 9.000 neurons, 400 pedidos |
| Aluno, por dia | 900 neurons, 40 pedidos | igual |
| Professor, por dia | 1.500 neurons, 40 pedidos | 3.000 neurons, 40 pedidos |

Ninguém leva mais que metade do teto do site. `AI_DAILY_NEURONS` em `0` desliga a IA. Pedido sem resposta no tempo conta inteiro para o site, não para a pessoa.

`AI_DAILY_NEURONS` só baixa o teto. O dia do site vira às 00:00 UTC. A cota da Cloudflare virou mais tarde em 30/12: às 08:22 UTC ainda recusava, às 20:10 UTC já aceitava.

**O que avisa,** por e-mail, no endereço do alerta de orçamento que a conta já tinha:

| Alerta na Cloudflare | Dispara |
|---|---|
| Sprachio: gasto acima de US$ 1 | qualquer cobrança da conta a partir de US$ 1 |
| Sprachio: metade da cota de IA | 5.000 neurons em 24 h, conta inteira |
| Sprachio: 80% da cota de IA | 8.000 neurons em 24 h, conta inteira |
| Sprachio: cota de IA esgotada | 1 pedido recusado por falta de cota (erro 4006) em 1 h |
| Sprachio homologação: erro ou aviso do site | 1 erro no registro do Worker em 1 h; inclui a conferência diária das 03:17 UTC |

Conferem a cada 10 minutos e repetem no máximo a cada 24 h. Um alerta de prova, igual aos de cota mas com limite 1, disparou e foi enviado às 20:38 UTC de 30/12; depois foi apagado. **Alerta avisa, não corta.** A Cloudflare não tem corte de gasto para IA e R2: num plano pago, só os tetos do site seguram a IA, e só a deste site. Os pedidos feitos à mão na mesma conta, como os testes de 29/12, contam na cota de 10.000 e não passam pelos tetos do site.

## E-mail

| Opção | Grátis | Observação |
|---|---|---|
| **Cloudflare Email Sending** | incluído no Workers pago, 3.000 por mês | sem outro fornecedor; em beta; o código já aceita (ligação `EMAIL`) |
| **Brevo** | 300 por dia | melhor cota grátis; põe a marca dela; desligar o rastreio de cliques |
| Mailjet | 200 por dia, 6.000 por mês | |
| Resend | 100 por dia, 3.000 por mês | |
| MailerSend | 500 por mês | |

As cotas dos quatro últimos vêm de comparativos de 2026, não da página de cada um. Todas as opções exigem registros DNS, que são decisão do dono. **Se contratar o plano pago, Email Sending dispensa a Brevo.**
