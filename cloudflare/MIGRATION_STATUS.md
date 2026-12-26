# Estado da migração

Atualizado em 26/12/2026, noite. **Não concluída.** O código está pronto e testado no CI; a versão nova não está no ar.

| | |
|---|---|
| Branch | `migration/cloudflare-native` |
| No ar | versão `09f77e9a`, código do commit `a485d0b`, IA simulada, autenticação antiga |
| Pronto, não publicado | tudo depois de `a485d0b`: Better Auth, Workers AI, foto, administração, exportação |
| D1 | migrações 0001 e 0002 aplicadas; **0003 pendente** |
| Produção, Supabase, DNS, `main` | sem alteração |

## Por que não foi publicada

O ambiente de desenvolvimento não acessa npm, então o pacote com Better Auth só é montado no GitHub Actions. Levar esse pacote ao Worker exige que o Actions grave ou publique algo, e isso depende da autorização do dono.

## Falta

1. Autorizar o caminho de publicação, ou rodar os três comandos de DEPLOYMENT.md.
2. Repetir contrato e jornadas na versão publicada.
3. Turnstile, e-mail e Google: criar credenciais.
4. Modelos DSD: não estão no repositório. Vêm do banco Supabase, com direito de uso confirmado.
5. Privacidade: textos legais e risco 1 de SECURITY_AUDIT.md.
6. Funções de relatório `sprach_ai_usage_summary` e `sprach_privacy_retention_inventory`: não portadas.
