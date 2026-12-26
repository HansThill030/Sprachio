# Publicar e operar

Nunca apontar para `sprach-staging`, domínio próprio ou produção.

## Testar

Em `cloudflare/`:

    npm ci
    npm run build && npm test && npm run test:browser && npm run test:mutation

O GitHub Actions roda tudo a cada push. Ele não publica nada.

## Publicar

Em `cloudflare/`, com Wrangler autenticado na conta certa:

    npm ci && node build.mjs
    npx wrangler d1 migrations apply sprach-staging-db --remote
    npx wrangler deploy

A migração 0003 vem antes do código. `wrangler deploy --dry-run` passa no CI.
Depois: `/api/health`, login das três contas, uma correção por IA.

## Segredos

`npx wrangler secret put NOME`. Só `AUTH_SECRET` é obrigatório, e já existe.

- **Turnstile**: criar um widget para `sprach-cloudflare-staging.hanspro-030.workers.dev`; `TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET`.
- **E-mail, Brevo**: 300 e-mails por dia grátis, conta aprovada por eles, domínio de envio com registros DNS. `BREVO_API_KEY` e `MAIL_FROM`. Resend dá 100 por dia. Cloudflare Email, no plano grátis, só envia a endereços verificados da própria conta.
- **Google**: cliente OAuth "Web", retorno `https://sprach-cloudflare-staging.hanspro-030.workers.dev/api/auth/callback/google`; `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.

## Contas

- Convites, papéis, pedidos de dados e IA por turma: página `/admin-access`.
- Primeiro administrador, ou sem acesso à página: `scripts/invite.mjs`.
- Aplicativo autenticador perdido: confirmar a identidade, apagar a linha em `auth_totp` e as sessões da pessoa.
- Trocar `AUTH_SECRET` encerra todas as sessões e invalida todos os TOTP: apagar `auth_totp` junto.

## Custos

Zero previsto. Workers AI dá 10.000 neurônios por dia sem cobrança; o banco trava em 9.000. Uma correção curta gastou 18. O teto conta só este aplicativo: outro uso de IA na mesma conta soma por fora. No plano gratuito do Workers, o limite é 10 ms de CPU por requisição e o login gasta mais; confirmar o plano antes de abrir a uma turma.

## Migração final (somente com ordem do dono)

1. Backup do Supabase e teste de restauração.
2. Exportar por tabela, manter os UUID, converter datas para ISO UTC e booleanos para 0/1.
3. Importar num D1 novo: usuários, perfis, turmas, membros, tarefas, entregas, resto. Conferir contagem e checksum por tabela e `PRAGMA foreign_key_check`.
4. Senhas: não importar os hashes; cada pessoa redefine pelo e-mail. Isso exige e-mail funcionando.
5. Janela curta com o Supabase em leitura, delta final, nova conferência, troca do domínio.
6. Reversão: domínio volta ao Supabase. Escritas feitas depois da troca precisam ser reaplicadas à mão, então a janela deve ser curta.
7. Desligar o Supabase só após 30 dias estáveis, backup guardado e ordem escrita do dono.

Antes disso: item 1 de DECISIONS.md, privacidade revisada (há menores entre os usuários) e latência medida no Brasil.
