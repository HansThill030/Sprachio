# Voltar atrás

Só afeta `sprach-cloudflare-staging`. As duas voltas foram ensaiadas em 26/12/2026. A migração 0004 só acrescenta colunas e uma tabela, então voltar o código basta.

## Código, cerca de 1 segundo

    npx wrangler rollback <versão>

Ou no painel: Worker, Deployments. Código e arquivos voltam juntos; o banco não.

| Versão | Conteúdo |
|---|---|
| `7bbae64a-1844-45c0-a569-a29583196610` | **no ar**: commit `8356b1b`, com Turnstile |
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

O histórico do D1 expira (7 dias no plano grátis, 30 no pago). A cópia completa está no R2, privada: `sprach-staging-storage/backup-d1-before-0003.json`, SHA-256 `1030022a4f45ff3eb6606ad932b4034cbc2fc4b525a69369601f72604dbd1dbe`.

Voltar o banco para antes da 0003 exige voltar o código para `09f77e9a`: o código novo precisa dela.

## Desligar partes

- IA real: variável `AI_PROVIDER` = `mock`.
- Turnstile: apagar o segredo `TURNSTILE_SECRET`.
- Tudo: desativar o endereço workers.dev.
