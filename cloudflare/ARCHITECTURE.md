# Arquitetura

Um Worker, `sprach-cloudflare-staging`. Arquivos estáticos pelo Workers Assets; `/api/*` pelo código em `src/`.

| Arquivo | Papel |
|---|---|
| `build.mjs` | gera `dist/` das páginas compartilhadas; falha se restar referência ao Supabase |
| `web/cf-client.js` | substitui o cliente Supabase no navegador |
| `src/worker.mjs` | rotas, CSRF, limites de corpo, cabeçalhos, log sem conteúdo |
| `src/auth.mjs` | Better Auth, links de uso único, TOTP, Turnstile, e-mail |
| `src/data.mjs` | lista fechada de tabelas, colunas, filtros e escopo por papel |
| `src/school.mjs` | turmas, papéis, cota, consentimento, correção escolar |
| `src/ai.mjs` | Workers AI ou simulação, teto diário, regras do sistema |
| `src/admin.mjs` | exportação e operações do administrador |
| `scripts/migrate.mjs` | Supabase para D1: só lê a origem e escreve arquivos |

Reaproveitado sem alteração: `supabase/functions/gemini-proxy-v2/{handler,privacy,rubric}.mjs`.

- O Worker roda ao lado do D1 (`placement`), limpa sessões e contadores vencidos às 03:17 UTC e repete quando o banco está ocupado.
- **D1**: tudo que é dado. Escritas concorrentes usam `db.batch()` com `changes()=1`.
- **Workers AI**: `@cf/google/gemma-4-26b-a4b-it`, texto e foto.
- **KV**: usado só durante a publicação. **R2**: guarda a cópia do banco; o site não usa.
- **Segredos**: lista em `wrangler.jsonc`.

O Supabase não é chamado em nenhum momento por esta versão.
