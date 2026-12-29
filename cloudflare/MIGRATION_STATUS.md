# Estado da migração

28/12/2026. **Homologação publicada e testada. Migração definitiva não feita: depende do dono.**

| | |
|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev |
| No ar | versão `3fec5fd6`, commit `486e9e3`: o código da turma só pede, o professor aceita |
| Pacote | branch `cloudflare-build`, commit `8bd077b`, 44 hashes conferidos na publicação |
| D1 | migrações 0001 a 0005 |
| Turnstile | ligado; segredos herdados da versão anterior |
| IA | Workers AI real |
| Google e Resend | integração pronta, desligada |
| Produção, Supabase, DNS, `main` | sem alteração |

Commits depois de `486e9e3` mudam só testes e documentos.

## Pendências

Todas em [PENDENCIAS.md](PENDENCIAS.md).
