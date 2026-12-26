# Operação

Rodar de `cloudflare/`, com Wrangler autenticado. Nunca apontar para `sprach-staging`, domínio próprio ou produção.

## Testar

    node cloudflare/build.mjs
    node cloudflare/test/run.mjs
    NODE_PATH=$(npm root -g) node cloudflare/test/e2e.mjs     # precisa do Playwright

Não há dependências de npm, por isso não há lockfile.

## Publicar

    wrangler d1 migrations apply sprach-staging-db --remote
    wrangler deploy

O primeiro deploy (26/12/2026) foi feito pela API, com os arquivos conferidos por hash contra o commit. O `wrangler.jsonc` ainda não foi executado: rode `wrangler deploy --dry-run` antes. `d1_migrations` já lista 0001 e 0002.

## Voltar atrás

- Código: `wrangler rollback <versão>`. Não mexe no banco.
- Dados: D1 Time Travel, `wrangler d1 time-travel restore sprach-staging-db --timestamp <hora>`. Substitui o banco inteiro; anotar a hora antes de cada migração.

## Contas

- Nova conta com link de 72 h: `cloudflare/scripts/invite.mjs`.
- Perdeu o aplicativo autenticador: confirmar a identidade e apagar a linha em `auth_totp`; apagar também as sessões da pessoa.
- Trocar `AUTH_SECRET` invalida todos os TOTP: apagar `auth_totp` junto.
- Liberar correção por IA simulada: aluno e professor ativam em Início; depois inserir a turma em `ai_class_allowlist(class_id, reviewed_by, expires_at)`. A correção manual não precisa disso.

## E-mail

O código usa o binding `send_email` chamado `EMAIL` e a variável `MAIL_FROM`. No plano gratuito a Cloudflare só envia para endereços verificados na própria conta; para qualquer destinatário exige o plano pago do Workers (documentação consultada em 26/12/2026). Nada foi contratado.

## Custos

Nenhuma contratação nova. O plano atual da conta não pôde ser lido. No plano gratuito o limite é 10 ms de CPU por requisição e o login gasta cerca de 18 ms numa máquina local; passou no teste remoto, mas confirme o plano antes de abrir para uma turma.

## Migração final (somente com ordem do dono)

1. Backup do Supabase e teste de restauração.
2. Exportar por tabela, manter os UUID, converter datas para ISO UTC e booleanos para 0/1.
3. Importar num D1 novo: usuários, perfis, turmas, membros, tarefas, entregas, resto. Conferir contagem e checksum por tabela e `PRAGMA foreign_key_check`.
4. Senhas: não importar os hashes; cada pessoa redefine pelo e-mail. Isso exige e-mail funcionando.
5. Janela curta com o Supabase em leitura, delta final, nova conferência, troca do domínio.
6. Reversão: domínio volta ao Supabase. Escritas feitas depois da troca precisam ser reaplicadas à mão, então a janela deve ser curta.
7. Desligar o Supabase só após 30 dias estáveis, backup guardado e ordem escrita do dono.

Antes disso: item 1 de DECISIONS.md, privacidade revisada (há menores entre os usuários) e latência medida no Brasil.
