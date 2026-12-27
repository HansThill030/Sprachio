# Sprachio na Cloudflare: comece aqui

Infraestrutura encerrada provisoriamente em 27/12/2026. Homologação no ar; migração definitiva não feita.

| | Homologação Cloudflare | Produção Supabase |
|---|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev | https://sprachio.hanst030.com |
| Código | commit `8356b1b` | commit `5b8f247`, publicado pela Vercel em 08/10/2026 |
| Banco e contas | D1, contas fictícias | Supabase, contas reais |
| IA | Workers AI | Gemini |

**Atenção:** `main` está 66 commits atrás do que está no ar. Publicar `main` devolveria o site a uma versão antiga.

## Independência, conferida em 27/12/2026

- O pacote Cloudflare não tem endereço do Supabase, e a política de segurança do navegador só permite falar com o próprio site e o Turnstile.
- O site atual não tem endereço da Cloudflare.
- Bancos, contas, sessões, segredos e IA são separados. Não há sincronização: o que se faz num não aparece no outro.
- Os dois responderam: páginas dos dois, API e banco da Cloudflare, porta de entrada do Supabase. **Não** entrei com conta real na produção.

## Documentos

| Quero | Documento |
|---|---|
| saber o que falta | [PENDENCIAS.md](PENDENCIAS.md) |
| preparar o redesign | [ETAPA_3_REDESIGN.md](ETAPA_3_REDESIGN.md), [PESQUISA.md](PESQUISA.md), [DESIGN_SYSTEM_AUDIT.md](DESIGN_SYSTEM_AUDIT.md) |
| voltar atrás, checkpoint | [ROLLBACK.md](ROLLBACK.md) |
| publicar, configurar, migrar | [DEPLOYMENT.md](DEPLOYMENT.md) |
| ver provas | [TEST_REPORT.md](TEST_REPORT.md), [COSTS.md](COSTS.md), [AI_QUALITY.md](AI_QUALITY.md) |
| segurança e leis | [SECURITY_AUDIT.md](SECURITY_AUDIT.md), [PRIVACY.md](PRIVACY.md), [CLOUDFLARE_LETTER.md](CLOUDFLARE_LETTER.md) |
| entender o código | [ARCHITECTURE.md](ARCHITECTURE.md), [API_CONTRACT.md](API_CONTRACT.md), [DECISIONS.md](DECISIONS.md), [PARITY_MATRIX.md](PARITY_MATRIX.md) |
| histórico | [PROGRESS.md](PROGRESS.md), [MIGRATION_STATUS.md](MIGRATION_STATUS.md) |

## Resultados

| Suíte | Resultado |
|---|---|
| Regras no Worker e D1 reais | 170/170 |
| Regras no GitHub | 171/171 |
| Jornadas no site, IA real | 50/50 |
| Carga até 500 alunos | 0 falhas após a correção |
| Navegador: Chromium com WCAG; Firefox e Android; WebKit em três formatos | 85/85; 52/52 cada; 52/52 cada |
| Safari real; iPhone e iPad simulados | 10/10 cada |
| Migração com dados falsos; mutação; Turnstile | 22/22; 38/38; 5/5 |

Limites de cada um em TEST_REPORT.md.
