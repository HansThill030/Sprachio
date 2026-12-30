# Estado da migração

30/12/2026. **Homologação publicada e testada. Migração definitiva não feita: depende do dono.**

| | |
|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev |
| No ar | versão `b7619196` (43), commit `414b35b`: telas novas |
| Pacote | branch `cloudflare-build`, commit `68e2c37`; cada arquivo no ar conferido por SHA-256 |
| D1 | migrações 0001 a 0007 |
| Turnstile | ligado; segredos herdados da versão anterior |
| IA | Workers AI real |
| Google e Resend | integração pronta, desligada |
| Produção, Supabase, DNS, `main` | sem alteração |

**No ar desde 30/12/2026, 10:12 UTC:** versão `b7619196` (43), commit `414b35b`, pacote `68e2c37`: telas novas, com as proteções de rascunho aprendidas da correção do Codex na produção. O segundo pedido automático à IA está desligado até o teste com o modelo real; a cota grátis de 29/12 ainda não tinha voltado às 00:46 UTC. Volta: `4b6d04e6`, sem mexer no banco.

**Ambiente definitivo:** banco e cópias criados na União Europeia, vazios, ensaiados com dados inventados. Ver [MIGRACAO.md](MIGRACAO.md).

## Pendências

Todas em [PENDENCIAS.md](PENDENCIAS.md).
