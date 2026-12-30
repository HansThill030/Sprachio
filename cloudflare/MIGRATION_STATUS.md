# Estado da migração

30/12/2026. **Homologação publicada e testada. Migração definitiva não feita: depende do dono.**

| | |
|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev |
| No ar | versão `6414cab2` (44), commit `39a4535`: telas novas |
| Pacote | branch `cloudflare-build`, commit `822161a`; cada arquivo no ar conferido por SHA-256 |
| D1 | migrações 0001 a 0008 |
| Turnstile | ligado; segredos herdados da versão anterior |
| IA | Workers AI real |
| Google e Resend | integração pronta, desligada |
| Produção, Supabase, DNS, `main` | sem alteração |

**No ar desde 30/12/2026, 15:36 UTC:** versão `6414cab2` (44), commit `39a4535`, pacote `822161a`: telas novas; o texto que perde para outro aparelho fica guardado 30 dias, com comparar, voltar e juntar; achados das duas revisões independentes corrigidos. O segundo pedido automático à IA está desligado até o teste com o modelo real; a cota grátis de 29/12 ainda não tinha voltado às 00:46 UTC. Volta: `b7619196`, sem mexer no banco.

**Ambiente definitivo:** banco e cópias criados na União Europeia, vazios, ensaiados com dados inventados. Ver [MIGRACAO.md](MIGRACAO.md).

## Pendências

Todas em [PENDENCIAS.md](PENDENCIAS.md).
