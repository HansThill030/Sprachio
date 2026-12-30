# Sprachio na Cloudflare: comece aqui

Telas novas no ar na homologação desde 30/12/2026. Migração definitiva não feita.

| | Homologação Cloudflare | Produção Supabase |
|---|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev | https://sprachio.hanst030.com |
| Código | commit `414b35b` | commit `5b8f247`, publicado pela Vercel em 08/10/2026 |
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

## Resultados, 30/12/2026

| Suíte | Resultado |
|---|---|
| Regras do servidor; rotas das telas novas | 212/212; 85/85 |
| Regras quebradas de propósito | 75/75 percebidas |
| Jornada inteira no Chromium; axe em 41 páginas, dois temas | 62/62; nada achado |
| Firefox, Pixel 7; WebKit de mesa, iPhone e iPad | tudo; 55/56, 56/56 e 56/56 (o caso do WebKit de mesa foi corrigido depois; ver TEST_REPORT) |
| Safari real no Mac; iPhone e iPad simulados | 12/12 cada |
| Site publicado: arquivos iguais ao commit, Turnstile, política de segurança | 9/9 |

Limites de cada um em TEST_REPORT.md.
