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

**Ao publicar, herdar da versão no ar:** `inherit` sem versão copia da última *enviada*, que pode ser outra. Pelo endereço `workers/workers/{id}/versions`, cada segredo aceita `version_id`. Foi assim em 28/12, sem ler nem redigitar segredo. Conferir na versão nova `AUTH_SECRET`, `TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY`, `RESEND_API_KEY` e `ALERT_EMAIL` antes de pôr no ar. `nextBindings`, em `scripts/bindings.mjs`, monta a lista e para se faltar um.

## Voltar sem religar a IA

**Nunca use `wrangler rollback` para a 59 ou mais antiga: a cota de IA volta junto com a versão.** Dois caminhos seguros:

| Situação | Fazer |
|---|---|
| Uma versão depois da 60 deu problema | voltar para a 60, `f43a576b`. Já tem cota zero |
| A própria 60 deu problema | publicar o ramo `preparo/volta-sem-ia`: é o código da 59, byte a byte, com `AI_DAILY_NEURONS` em `0`. Passa pelos testes e herda as chaves, como toda publicação |

Depois de qualquer volta, conferir na versão no ar: `AI_DAILY_NEURONS` é `0`. No site definitivo a cota também é `0` no arquivo de configuração; antes faltava a linha, e faltar queria dizer ligada.

## Depois da migração 0009 (instituições)

A 0009 só acrescenta. Voltar o código não pede voltar o banco. **Mas o banco caber não prova que a volta é segura**, então a volta foi testada com o mesmo teste de isolamento, duas instituições inventadas e 672 tentativas de fora:

| Banco | Para onde voltar |
|---|---|
| nenhuma instituição criada | qualquer versão da tabela abaixo, com a regra da IA acima |
| **uma instituição ou mais** | **só `74bf611` (`preparo/v60-estabilizacao`) ou mais nova.** A 60 e as anteriores não passaram em tudo |

Conferir antes: `SELECT count(*) FROM instituicoes`. O teste roda a cada envio contra `74bf611`; se o ponto de volta mudar, mudar também em `cloudflare.yml`.

Durante a volta, administrador de instituição vira professor comum, e ninguém convida para uma instituição. Turmas, entregas e aceites continuam.

Desfazer a 0009 de verdade só com o marcador do D1 tirado antes dela: perde o que veio depois.

## Código, cerca de 1 segundo

    npx wrangler rollback <versão>

Ou no painel: Worker, Deployments. Código e arquivos voltam juntos; o banco não.

| Versão | Conteúdo |
|---|---|
| `f43a576b-c990-48fe-b2a7-9de1e7381d42` | **no ar** desde 01/01, 16:08 UTC: versão 60, commit `1abc95c`, pacote `f91fb3b`. Sem mexer no banco; marcador antes dela: `00000089-00000000-00005153-4bda295fc1c347b678ce1fc3f7c22100` |
| `cee86264-d47a-4450-996c-4bb37d0d8e4e` | 01/01, 00:32 UTC: versão 59, código da 53, com `ALERT_EMAIL` e as chaves do Google. **Não voltar direto: religa a IA** (cota de 3.000). Usar `preparo/volta-sem-ia`. Antes dela não há chaves do Google |
| `998ad8cb-c9ce-4f43-9fa4-f7a240a9cee8` | 31/12, 22:02 UTC: versão 54, o mesmo código da 53 com `ALERT_EMAIL` posto pelo dono |
| `46ea8058-1922-4e64-8435-362b662edca1` | volta imediata, sem mexer no banco: versão 53, commit `8375aca`, marca C3. Sem `ALERT_EMAIL`: os avisos ficam só no registro |
| `682e589e-7309-4773-be70-4e968a26d071` | volta imediata, sem mexer no banco: versão 51, o mesmo código da 49 com a chave do Resend posta pelo dono; sem `ALERT_EMAIL` |
| `9df37147-12ae-4ffc-ae7c-253bdcc77984` | **não usar**: versão 52, marca C3, meia hora no ar; um aparelho aberto no minuto da troca podia guardar arquivos misturados |
| `9ac5e799-0347-4806-9795-f13ebeb6d269` | sem a chave do Resend: o envio de e-mail desliga. Commit `7c35a4e`, privacidade, permissões, simulados e limites da IA |
| `441579eb-c116-4963-88c6-2cc705d8a4e1` | sem mexer no banco, sem a chave do Resend: commit `5987ded`, pendências da auditoria da versão 44 |
| `09857ef9-8d97-4235-b976-10c27581e635` | sem mexer no banco: commit `674fd62`, rascunhos e entregas com recibo |
| `7f49addd-96a6-44da-9404-a2ad2fbb60e0` | sem mexer no banco. Página aberta na 47 pede para verificar a entrega até ser recarregada: commit `55b3fee`, com Turnstile, `AI_SECOND_REQUEST=yes` e `AI_DAILY_NEURONS=3000` |
| `66f77576-1dd2-41e0-9563-83463b80c070` | sem mexer no banco: commit `39a4535`, as mesmas telas, teto de 9.000 neurons |
| `6414cab2-eba2-4de5-84fe-724655f5dd81` | sem mexer no banco: o mesmo commit `39a4535`, sem o segundo pedido à IA |
| `b7619196-0408-4160-9286-c0b23353376c` | sem mexer no banco: commit `414b35b`, telas novas, com Turnstile. Testada com a migração 0008 |
| `0d061c3e-5cac-4c61-9144-2a1d4a59538b` | no ar de 30/12, 01:00 UTC: commit `a1a56cd`, telas novas, com Turnstile |
| `de0764e7-5393-4edf-8751-ecf2b8cd9b68` | commit `26615c7`, telas novas, primeira meia hora |
| `4b6d04e6-cb7e-4c7c-9126-e4a0c585451a` | **para voltar às telas antigas**: commit `fe2c812`, com Turnstile. Funciona com o banco de hoje: testada com a migração 0007 |
| `3fec5fd6-5062-4aa6-ba5d-11778f6db521` | commit `486e9e3`, com Turnstile |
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
| Antes da migração 0007 | `00000042-00000000-00005150-432db9602169658ec760150949ffefa9` |
| Antes da migração 0008 | `00000051-00000000-00005151-0ec968c82c40ea48ef2b9147edb789a0` |
| Antes da versão 47 | `00000059-00000000-00005152-94ddc0068e58b4a1e4974fba9a1cf5df` |
| Antes da versão 48 | `0000005d-00000000-00005152-bf07ea946bf34bef2920fbf4826b9d4b` |
| Antes da versão 53 | `0000006d-00000000-00005152-ed30c26f5d66fb83c0cb6d376305dcdf` |
| Antes da versão 52 | `0000006c-00000000-00005152-a542835fd0e188ff84aa15eb2962b971` |
| Antes da versão 49 | `00000061-00000000-00005152-49d3fcaef12e5acf834acc02234dc999` |

O histórico do D1 expira (7 dias no plano grátis, 30 no pago). A cópia completa está no R2, privada: `sprach-staging-storage/backup-d1-before-0003.json`, SHA-256 `1030022a4f45ff3eb6606ad932b4034cbc2fc4b525a69369601f72604dbd1dbe`.

As migrações 0005 (pedidos de entrada), 0006 (e-mails por dia), 0007 (telas novas: colunas e quatro tabelas) e 0008 (versões guardadas: uma tabela, uma coluna, índices) só acrescentam. O código antigo funciona com elas; voltar o código basta.

Voltar o banco para antes da 0003 exige voltar o código para `09f77e9a`: o código novo precisa dela.

## Desligar partes

- IA real: variável `AI_PROVIDER` = `mock`.
- Turnstile: apagar o segredo `TURNSTILE_SECRET`.
- Tudo: desativar o endereço workers.dev.
