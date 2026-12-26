# Estado da migração

26/12/2026, noite. **Homologação publicada e testada. Migração definitiva não feita: depende do dono.**

| | |
|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev |
| No ar | versão `876b260e`, commit `4de0026` |
| Pacote | branch `cloudflare-build`, commit `b338790`, hashes conferidos na publicação |
| D1 | migrações 0001, 0002 e 0003 |
| Turnstile | ligado |
| IA | Workers AI real |
| Google e Brevo | integração pronta, desligada |
| Produção, Supabase, DNS, `main` | sem alteração |

Commits depois de `4de0026` mudam só testes e documentos.

## Falta

1. Dono entrar uma vez com o Turnstile ligado.
2. Credenciais Google e Brevo (DEPLOYMENT.md).
3. Decidir a região do banco antes de dados reais (PRIVACY.md).
4. Revisão jurídica (PRIVACY.md, parte 3).
5. Modelos DSD, com direito de uso.
6. Plano do Workers, antes de abrir a uma escola inteira (TEST_REPORT.md, CPU).
