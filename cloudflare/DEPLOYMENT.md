# Publicar e operar

Nunca apontar para `sprach-staging`, domínio próprio ou produção.

## Testar

Em `cloudflare/`:

    npm ci
    npm run build && npm test && npm run test:browser && npm run test:mutation

O GitHub Actions roda tudo a cada push. Se passar, grava o pacote na branch `cloudflare-build`, com `manifest.json` (commit de origem e SHA-256 de cada arquivo). Essa branch não publica nada na Cloudflare.

### No Worker real

`contract/remote.js` do pacote roda o contrato dentro do Worker, no D1 real, em `/<TEST_KEY>/1` e `/<TEST_KEY>/2`. Publicar de novo entre as duas metades: a primeira gasta a folga de CPU do plano grátis. Depois, publicar o aplicativo.

### Jornadas no site publicado

Com o Turnstile desligado, fazer um commit com `[journey]` na mensagem. O GitHub inventa contas e mostra só os hashes, como status do commit (`journey/password`, `journey/links`). O operador insere em `user`, `account`, `perfis` e `verification`: professor `prof@example.test`, admin `admin-jornada@example.test`, link de cadastro de `aluna@example.test` (primeiros 64 caracteres) e, depois que ela entrar, o link `reset:<id>` (últimos 64). Apagar as contas no fim.

## Publicar

Em `cloudflare/`, com Wrangler autenticado na conta certa:

    npm ci && node build.mjs
    npx wrangler d1 migrations apply sprach-staging-db --remote
    npx wrangler deploy

A migração 0003 vem antes do código. `wrangler deploy --dry-run` passa no CI.
Depois: `/api/health`, login das três contas, uma correção por IA.

## Segredos

`npx wrangler secret put NOME`. Só `AUTH_SECRET` é obrigatório, e já existe.

### Turnstile

Widget `sprach-cloudflare-staging`, modo gerenciado, só para este endereço. Chaves já no Worker.

### Google (o botão fica escondido até existir)

1. Em `console.cloud.google.com`, criar um projeto e abrir **Google Auth Platform**.
2. **Get started**: nome Sprachio, e-mail de suporte, público **External**, contato. Enquanto o app estiver em teste, só entram os e-mails da lista de usuários de teste.
3. **Clients**, **Create client**, tipo **Web application**.
4. Em **Authorized redirect URIs**, exatamente:
   `https://sprach-cloudflare-staging.hanspro-030.workers.dev/api/auth/callback/google`
5. Copiar o **Client secret** na hora. O Google só mostra uma vez.
6. No painel da Cloudflare, Worker `sprach-cloudflare-staging`, **Settings**, **Variables and Secrets**, tipo **Secret**: `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. Nunca mandar por chat.
7. Testar: conta nova entra como aluno; conta já existente com o mesmo e-mail é a mesma conta.

O aplicativo pede só nome e e-mail.

### Brevo (cadastro e recuperação ficam fechados até existir)

1. Criar conta grátis em `brevo.com`. O plano grátis dá 300 e-mails por dia.
2. **Senders, Domains & Dedicated IPs**, **Domains**, adicionar um subdomínio só para isso, por exemplo `mail.hanst030.com`. Escolher a configuração **manual**. A automática altera o DNS sozinha.
3. A Brevo mostra os registros: código Brevo (TXT), DKIM e DMARC. **Não publicar sem decisão do dono.** Se já houver DMARC no domínio, não criar um segundo.
4. Publicados os registros, voltar à Brevo e autenticar. Pode levar até 48 horas.
5. **SMTP & API**, **API Keys**, criar uma chave.
6. Na Cloudflare, como acima: segredo `BREVO_API_KEY` e variável `MAIL_FROM`, por exemplo `nao-responda@mail.hanst030.com`.
7. Testar: cadastro, confirmação, recuperação, convite.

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
