# Voltar atrás

Só afeta `sprach-cloudflare-staging`. As duas voltas foram ensaiadas em 26/12/2026. A migração 0004 só acrescenta colunas e uma tabela, então voltar o código basta.

## Checkpoint estável: 27/12/2026

| Peça | Ponto |
|---|---|
| Código | commit `8356b1bddfdc849d8f17bf154fbde81b50c28b67`, na branch `migration/cloudflare-native` |
| Worker | versão `7bbae64a-1844-45c0-a569-a29583196610` |
| Pacote | `cloudflare-build`, commit `9af22e326493fd3ea94c69efa87fedc49698204b`, com SHA-256 de cada arquivo |
| Banco | marcador `00000029-00000000-0000514e-08a00a50ebbc27cd948d654d37cd43ed`, vale até 03/01/2027 |
| Cópia do banco | R2 privado, `sprach-staging-storage/checkpoint-2026-12-27.json`, relida e igual, SHA-256 `0bf2552ebe73d8b382d1a61cd09f67fcc92c1b9c222697f82b7f1a929343dce6`, sem prazo |

Voltar tudo: os dois comandos abaixo com esses valores.

**Ao publicar, herdar da versão no ar:** `inherit` sem versão copia da última *enviada*, que pode ser outra. Pelo endereço `workers/workers/{id}/versions`, cada segredo aceita `version_id`. Foi assim em 28/12, sem ler nem redigitar segredo. Conferir na versão nova `AUTH_SECRET`, `TURNSTILE_SECRET` e `TURNSTILE_SITE_KEY` antes de pôr no ar.

## Código, cerca de 1 segundo

    npx wrangler rollback <versão>

Ou no painel: Worker, Deployments. Código e arquivos voltam juntos; o banco não.

| Versão | Conteúdo |
|---|---|
| `4b6d04e6-cb7e-4c7c-9126-e4a0c585451a` | **no ar** desde 29/12: commit `fe2c812`, com Turnstile. E-mails, cópia diária e avisos |
| `3fec5fd6-5062-4aa6-ba5d-11778f6db521` | anterior, para voltar: commit `486e9e3`, com Turnstile |
| `7bbae64a-1844-45c0-a569-a29583196610` | commit `8356b1b`, com Turnstile |
| `07e15481-e3d3-45a2-9ac1-1665561df14f` | mesmo código, sem Turnstile |
| `876b260e-b142-40b8-a91a-8a14e7188fcd` | commit `4de0026`, com Turnstile |
| `60d3a612-ec11-4b7b-b218-8f9096925737` | commit `4de0026`, sem Turnstile |
| `f4558836-b248-43c2-9de5-ee3afd12b0b8` | commit `5b3a6a8`; correção escolar por IA falha |
| `09f77e9a-6f90-4e5f-b5b0-4e9730d4de89` | autenticação antiga, IA simulada |

As versões entre elas são auxiliares de publicação e de teste. **Não usar.** Ao trocar a autenticação, todos entram de novo.

## Banco, cerca de 1 segundo

    npx wrangler d1 time-travel restore sprach-staging-db --bookmark <marcador>

Troca o banco inteiro: o que veio depois se perde.

| Ponto | Marcador |
|---|---|
| Antes da migração 0003 | `0000000c-00000000-0000514d-7f471f7c773eb83bfab7d8e2a4888a47` |
| Logo depois da 0003 | `0000000d-00000002-0000514d-94ece5c5c6df2b6e339e44f509fcf2ee` |
| Antes da migração 0004 | `0000001b-00000000-0000514e-77bb273618103e3109fd08e2552b5d33` |
| Antes da migração 0005 | `0000002d-00000000-0000514f-a44580bc16b77bd439fa5c8eaae94213` |
| Antes da migração 0006 | `00000030-00000000-00005150-6d04c12660b80481c146b5489b04fa6d` |

O histórico do D1 expira (7 dias no plano grátis, 30 no pago). A cópia completa está no R2, privada: `sprach-staging-storage/backup-d1-before-0003.json`, SHA-256 `1030022a4f45ff3eb6606ad932b4034cbc2fc4b525a69369601f72604dbd1dbe`.

As migrações 0005 (pedidos de entrada) e 0006 (e-mails por dia) só acrescentam uma tabela cada. O código antigo funciona com ela; voltar o código basta.

Voltar o banco para antes da 0003 exige voltar o código para `09f77e9a`: o código novo precisa dela.

## Desligar partes

- IA real: variável `AI_PROVIDER` = `mock`.
- Turnstile: apagar o segredo `TURNSTILE_SECRET`.
- Tudo: desativar o endereço workers.dev.
