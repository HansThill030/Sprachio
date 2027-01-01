# Arquitetura

Um Worker, `sprach-cloudflare-staging`. Arquivos estáticos pelo Workers Assets; `/api/*` pelo código em `src/`.

| Arquivo | Papel |
|---|---|
| `build.mjs` | gera `dist/` de `web/app/`; falha se achar Supabase, CDN ou HTML montado por texto. Não usa as páginas da raiz, que são da produção |
| `web/app/` | as telas novas: módulos ES sem biblioteca. `nucleo.js` (nós, API, endereços), `pecas.js` (componentes), `rascunho.js` (texto no aparelho e no servidor), `icones.js` (Phosphor), uma parte por área: `entrada`, `aluno`, `praticar`, `professor`, `conta`, `admin` |
| `web/app/tokens.css`, `pecas.css`, `telas.css` | tokens claro e escuro, componentes, telas |
| `web/service-worker.js` | páginas sem internet; nunca guarda `/api/` |
| `src/aula.mjs` | rotas das telas de aluno e professor (`/api/v1/app/*`) |
| `src/worker.mjs` | rotas, CSRF, limites de corpo, cabeçalhos, log sem conteúdo |
| `src/auth.mjs` | Better Auth, links de uso único, TOTP, Turnstile, e-mail |
| `src/data.mjs` | lista fechada de tabelas, colunas, filtros e escopo por papel |
| `src/school.mjs` | turmas, papéis, cota, consentimento, correção escolar |
| `src/ai.mjs` | Workers AI ou simulação, teto diário, regras do sistema, instruções da prática |
| `src/admin.mjs` | exportação e operações do administrador: o do site em tudo, o de uma instituição só dentro dela (`inside`, `tiedTo` em `school.mjs`) |
| `scripts/migrate.mjs` | Supabase para D1: só lê a origem e escreve arquivos |

Reaproveitado sem alteração: `supabase/functions/gemini-proxy-v2/{handler,privacy,rubric}.mjs`.

- Uma página só serve todos os endereços. As portas (`/login`, `/convite`, `/reset-password`) ficam fora da parte com sessão, e só `/login` pode carregar o Turnstile. A política de segurança não aceita script nem estilo dentro da página.
- O Worker roda ao lado do D1 (`placement`), limpa sessões e contadores vencidos às 03:17 UTC e repete quando o banco está ocupado.
- **D1**: tudo que é dado. Escritas concorrentes usam `db.batch()` com `changes()=1`.
- **Workers AI**: `@cf/google/gemma-4-26b-a4b-it`, texto e foto. O segundo pedido automático, para quando o serviço trava, fica atrás da variável `AI_SECOND_REQUEST=yes`: ligado na homologação, depois do teste com o modelo real. O teto do dia é 9.000 neurons; `AI_DAILY_NEURONS` só pode baixar esse valor (homologação: 3.000).
- **KV**: usado só durante a publicação. **R2**: guarda a cópia do banco; o site não usa.
- **Segredos**: lista em `wrangler.jsonc`.

O Supabase não é chamado em nenhum momento por esta versão.
