# Estado da migração

30/12/2026. **Homologação publicada e testada. Migração definitiva não feita: depende do dono.**

| | |
|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev |
| No ar | versão `7f49addd` (46), commit `55b3fee`: telas novas |
| Pacote | branch `cloudflare-build`, commit `81bf16a`; cada arquivo no ar conferido por SHA-256 |
| D1 | migrações 0001 a 0008 |
| Turnstile | ligado; segredos herdados da versão anterior |
| IA | Workers AI real |
| Google e Resend | integração pronta, desligada |
| Produção, Supabase, DNS, `main` | sem alteração |

**No ar desde 30/12/2026, 20:47 UTC:** versão `7f49addd` (46), commit `55b3fee`, pacote `81bf16a`: a versão 45 com um teto de IA de 3.000 neurons por dia, só na homologação. As telas são os mesmos arquivos. O que a 45 trouxe: telas novas; o texto que perde para outro aparelho fica guardado 30 dias, com comparar, voltar e juntar; achados das duas revisões independentes corrigidos. O segundo pedido automático à IA está ligado desde as 20:12 UTC, depois do teste com o modelo real. Volta: `66f77576` (45), sem mexer no banco.

**Ambiente definitivo:** banco e cópias criados na União Europeia, vazios, ensaiados com dados inventados. Ver [MIGRACAO.md](MIGRACAO.md).

## Pendências

Todas em [PENDENCIAS.md](PENDENCIAS.md).
