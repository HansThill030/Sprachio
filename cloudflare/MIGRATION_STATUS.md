# Estado da migração

30/12/2026. **Homologação publicada e testada. Migração definitiva não feita: depende do dono.**

| | |
|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev |
| No ar | versão `0d061c3e` (42), commit `a1a56cd`: telas novas |
| Pacote | branch `cloudflare-build`, commit `8b9f0f8`; cada arquivo no ar conferido por SHA-256 |
| D1 | migrações 0001 a 0007 |
| Turnstile | ligado; segredos herdados da versão anterior |
| IA | Workers AI real |
| Google e Resend | integração pronta, desligada |
| Produção, Supabase, DNS, `main` | sem alteração |

**No ar desde 30/12/2026, 01:00 UTC:** versão `0d061c3e` (42), commit `a1a56cd`, pacote `8b9f0f8`: telas novas. O segundo pedido automático à IA está desligado até o teste com o modelo real; a cota grátis de 29/12 ainda não tinha voltado às 00:46 UTC. Volta: `4b6d04e6`, sem mexer no banco.

**Ambiente definitivo:** banco e cópias criados na União Europeia, vazios, ensaiados com dados inventados. Ver [MIGRACAO.md](MIGRACAO.md).

## Pendências

Todas em [PENDENCIAS.md](PENDENCIAS.md).
