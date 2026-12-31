# Publicar e operar

Nunca apontar para `sprach-staging`, domínio próprio ou produção.

## Testar

Em `cloudflare/`:

    npm ci
    npm run build && npm test && npm run test:browser && npm run test:mutation

O GitHub Actions roda tudo a cada push, em Chromium, Firefox, WebKit, Safari de verdade no macOS e simuladores de iPhone e iPad. O pacote nasce num trabalho separado dos testes. Se passar, grava o pacote na branch `cloudflare-build`, com `manifest.json` (commit de origem e SHA-256 de cada arquivo). Essa branch não publica nada na Cloudflare.

### No Worker real

`contract/remote.js` do pacote roda o contrato dentro do Worker, no D1 real, em `/<TEST_KEY>/1` e `/<TEST_KEY>/2`. Publicar de novo entre as duas metades: a primeira gasta a folga de CPU do plano grátis. Depois, publicar o aplicativo.

### Jornadas

`test/e2e.mjs` faz tudo que uma pessoa faz, em navegador de verdade, com o servidor local. No site publicado não dá: o Turnstile fica ligado e recusa robôs.

### Carga

Só num site separado, sem Turnstile. Não desligar o da homologação.

Commit com `[load]` (30, 100, 300 e 500) ou `500 pupils [load]`. O operador insere `carga1@` a `carga500@example.test` com o hash mostrado. Gasta perto de 30 mil linhas escritas do limite diário. Apagar no fim.

## Publicar

Em `cloudflare/`, com Wrangler autenticado na conta certa:

    npm ci && node build.mjs
    npx wrangler d1 migrations apply sprach-staging-db --remote
    npx wrangler deploy

As migrações vêm antes do código. O agendamento noturno (`17 3 * * *`) e o lugar do Worker (`placement`) estão no `wrangler.jsonc`; ao publicar pela API, enviar os dois. `wrangler deploy --dry-run` passa no CI.
Depois: `/api/health`, login das três contas, uma correção por IA.

## Segredos

`npx wrangler secret put NOME`. Só `AUTH_SECRET` é obrigatório, e já existe.

### Turnstile

Widget `sprach-cloudflare-staging`, modo gerenciado, só para este endereço. Chaves já no Worker. Publicar sem perdê-las: ver ROLLBACK.md. Teste do site publicado, sem resolver desafio: commit com `[human]`. Ele também confere o SHA-256 de cada arquivo no ar.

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

### Resend (cadastro e recuperação ficam fechados até existir)

1. Criar conta grátis em `resend.com`, com segundo fator. 100 e-mails por dia, 3.000 por mês, contando enviados e recebidos.
2. **Domains**, adicionar `mail.hanst030.com`. O Resend mostra três registros: MX e SPF em `send.mail`, DKIM em `resend._domainkey.mail`. **Não publicar sem decisão do dono.** O domínio já tem DMARC em `quarantine`: não criar outro.
3. Esperar "Verified". Deixar desligado o rastreio de cliques e aberturas: ele reescreve os links com o código secreto.
4. **API Keys**: uma chave só de envio, só deste domínio.
5. Na Cloudflare, como acima, os dois com o tipo **Secret**: `RESEND_API_KEY` e `ALERT_EMAIL`, para onde vão os avisos ao dono. O endereço nunca entra neste repositório. `MAIL_FROM` já está no `wrangler.jsonc`: `nao-responda@mail.hanst030.com`.
6. Testar: cadastro, confirmação, recuperação, convite, aceite na turma, retorno publicado.

Os textos ficam em `src/mail.mjs`. O mesmo arquivo gera os modelos do painel do Supabase: `node scripts/mail-templates.mjs <pasta>`. Avisos de turma param em 60 por dia e cadastros em 70; o resto fica para senhas, convites e avisos ao dono. Escola com mais de 70 cadastros por e-mail num dia precisa de plano pago ou de convites em dias diferentes.

### Ou Cloudflare Email Sending, com o Workers pago

1. No painel, **Email Service**, adicionar o domínio e revisar os registros DNS antes de publicar.
2. No `wrangler.jsonc`: `"send_email": [{ "name": "EMAIL" }]` e a variável `MAIL_FROM`.
3. Publicar e testar como acima. Nenhuma chave para guardar.

## Contas

- Convites, papéis, pedidos de dados e IA por turma: página `/admin-access`.
- Administrador, o primeiro e o segundo: `scripts/invite.mjs`, sempre fora do site. Fica no Registro. Um administrador só pode zerar o segundo passo do outro.
- Tirar um administrador: `UPDATE perfis SET role='teacher'` e `DELETE FROM session` para aquela conta, no D1, com ordem do dono.
- Primeiro acesso de professor ou administrador: com o e-mail ligado, um código vai para a caixa da pessoa antes de aparecer a chave do autenticador. Senha roubada não basta.
- Aplicativo autenticador perdido: confirmar a identidade, apagar a linha em `auth_totp` e as sessões da pessoa.
- Trocar `AUTH_SECRET` encerra todas as sessões e invalida todos os TOTP: apagar `auth_totp` junto.

## Rotina diária, backup e avisos

Todo dia às 03:17 UTC o Worker apaga o que venceu, confere, avisa e copia o banco para o R2 (`backup/AAAA-MM-DD.json`, 30 dias). Confere: segundo fator bloqueado, cota de e-mail, cota e falhas da IA, pedidos de dados parados há 7 dias, tamanho do banco, cadastro sem Turnstile, falta da cópia de ontem. Achou algo: linha `alert` no registro do Worker e e-mail para `ALERT_EMAIL`.

### Testar o aviso ao dono

A página Registro da administração tem o botão **Enviar um aviso de teste**. Ele usa o mesmo caminho do aviso da madrugada. Só administrador com segundo fator; um pedido a cada 10 minutos; fica no Registro. O endereço não aparece na tela, na resposta nem no registro.

1. Confirmar que nenhuma auditoria está em curso. Publicar.
2. Entrar como administrador, abrir Registro, apertar o botão uma vez.
3. Ler a resposta. **Saiu**: o Resend aceitou. **Não saiu**: ver `alert_mail_failed` no registro do Worker. **Desligados**: `ALERT_EMAIL` ou `RESEND_API_KEY` sumiu; ver abaixo.
4. Procurar na caixa "Sprachio: teste de aviso", também no spam. Só isto prova a entrega.
5. Apertar de novo: deve dizer para esperar 10 minutos.
6. Anotar data e resultado no TEST_REPORT.md, sem o endereço.

O teste prova o endereço, a chave e o caminho do e-mail. Não prova que a rotina das 03:17 rodou: isso se vê pela cópia do dia no R2.

### O que o dono guardou no Worker

`RESEND_API_KEY`, `ALERT_EMAIL` e os outros segredos só existem no Worker. Cada publicação leva todos junto:

- **Pela API:** `scripts/bindings.mjs`, função `nextBindings`. O `wrangler.jsonc` diz os recursos e os valores simples; o resto vem da versão no ar. Texto comum posto à mão vira segredo. Se faltar algum da lista, ela para. Ao comparar versões, mostrar só nome e tipo, nunca `text`.
- **Pelo GitHub:** `publicar.yml` lê os nomes no Worker antes de publicar. Falta algum, ou algum está como texto comum: para, sem mostrar o valor. O `wrangler` mostraria textos comuns na comparação com o painel, e o registro deste repositório é público.
- **Trocar o endereço:** painel, Worker, Settings, Variables and Secrets, editar, tipo Secret. Isso publica uma versão nova na hora: não fazer durante uma auditoria.

Voltar uma cópia, sempre num banco **novo**: baixar do R2, juntar em `apagados.txt` os nomes que estão em `erased/` (contas excluídas não podem voltar), `node scripts/restore.mjs copia.json volta.sql apagados.txt`, criar o banco, aplicar as migrações, executar `volta.sql`, trocar o identificador no `wrangler.jsonc`. Sessões não voltam: todos entram de novo. A cópia tem dados pessoais e senhas embaralhadas: apagar do computador depois. Para desfazer um erro recente, o marcador do D1 (ROLLBACK.md) é mais rápido.

## Custos

Ver COSTS.md.

## Publicar pelo GitHub

**Sozinho, só na homologação:** com a variável do repositório `PUBLICAR_HOMOLOGACAO` em `sim`, cada envio com todos os testes verdes, Safari junto, publica. Se a conferência depois falhar, a versão anterior volta. Sem a variável, nada acontece. A produção nunca publica sozinha. Commit com `[skip ci]` não testa nem publica.

**À mão:** Marca `homologacao-N` ou `producao-N` num commit com testes verdes: `git tag homologacao-38 && git push origin homologacao-38`. O fluxo `publicar.yml` confere os testes, mostra o ponto de volta, aplica migrações, publica e, na homologação, confere o endereço e o Turnstile. Precisa do segredo `CLOUDFLARE_API_TOKEN` (Workers Scripts, D1, R2 e KV: editar, só esta conta) no ambiente do GitHub com o mesmo nome. Sem ele, para antes de publicar. Os dois ambientes têm segredos, bancos, cópias e Workers próprios; só a cota diária de IA é da conta inteira.

## Migração do Supabase (somente com ordem do dono)

A ferramenta só **lê** o Supabase e só **escreve arquivos**. Foi ensaiada com PostgreSQL local e 47 pessoas inventadas: `node test/migration.mjs`, também no GitHub. Nunca rodou contra o Supabase real.

    export SOURCE_URL='postgresql://...'            # usuário que lê auth e public; nunca aparece na tela
    node scripts/migrate.mjs export ~/migracao      # uma transação só de leitura, tudo do mesmo instante
    node scripts/migrate.mjs plan ~/migracao        # import.sql, rollback.sql, report.json
    npx wrangler d1 time-travel info BANCO          # guardar o marcador
    npx wrangler d1 execute BANCO --remote --file ~/migracao/import.sql
    npx wrangler d1 export BANCO --remote --output copia.sql && sqlite3 copia.db < copia.sql
    node scripts/migrate.mjs verify ~/migracao copia.db

`plan` testa cada linha contra as regras reais do D1 e lista em `report.json` o que não cabe: e-mail repetido, referência quebrada, texto acima de 95 KB, coluna sem lugar. Só importar com a lista vazia ou decidida. Os arquivos têm dados pessoais: ficam fora do repositório e são apagados no fim.

### Contas

| No Supabase | No D1 |
|---|---|
| Identificador da pessoa | o mesmo |
| Senha | **não copiada**; cada pessoa cria outra pelo link "esqueci a senha". Exige e-mail funcionando |
| Google | ligado pelo código do Google, só com e-mail confirmado |
| Segundo fator | cadastrar de novo |
| Conta suspensa | continua suspensa |
| Consentimento de IA | histórico copiado, permissão **pedida de novo**, porque o fornecedor mudou |

### Dois sistemas ao mesmo tempo

Só um lado grava. Até a troca, o Supabase é o único com dados de verdade, e o D1 é recarregado quantas vezes for preciso: `rollback.sql` antigo, exportar, `plan`, importar, verificar. Mudanças, novidades e exclusões entram na nova carga. Não há gravação dupla: dois bancos aceitando escrita podem discordar, e ninguém saberia qual está certo. Se a importação for cortada no meio, `verify` acusa; voltar pelo marcador e repetir.

### Voltar

`rollback.sql` apaga só o que foi importado e **se recusa** se alguém já trabalhou depois. Nesse caso, decidir à mão ou usar o marcador, que perde esse trabalho.

### Ordem do dia

Em [MIGRACAO.md](MIGRACAO.md).
