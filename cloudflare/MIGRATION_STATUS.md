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

Commits depois de `fe2c812` mudam só testes e documentos.

## Pendências

Todas em [PENDENCIAS.md](PENDENCIAS.md).
