# Estado da migração

29/12/2026. **Homologação publicada e testada. Migração definitiva não feita: depende do dono.**

| | |
|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev |
| No ar | versão `4b6d04e6`, commit `fe2c812`: e-mails pelo Resend (desligado até existir a chave), cópia diária, avisos ao dono |
| Pacote | branch `cloudflare-build`, commit `63a54f2`; código e página nova conferidos por SHA-256 na publicação |
| D1 | migrações 0001 a 0006 |
| Turnstile | ligado; segredos herdados da versão anterior |
| IA | Workers AI real |
| Google e Resend | integração pronta, desligada |
| Produção, Supabase, DNS, `main` | sem alteração |

**Autorizado, esperando a cota gratuita da IA voltar para o teste com o modelo real:** versão `f6feef04` (39), commit `c7198aa`, pacote `022eec6`. Segundo pedido quando o Gemma trava, um pedido por vez, texto guardado em qualquer falha, resposta incompleta recusada, soma de pontos conferida, código por e-mail no primeiro acesso da equipe. Não muda o banco. Volta: `4b6d04e6`.

**Ambiente definitivo:** banco e cópias criados na União Europeia, vazios, ensaiados com dados inventados. Ver [MIGRACAO.md](MIGRACAO.md).

## Pendências

Todas em [PENDENCIAS.md](PENDENCIAS.md).
