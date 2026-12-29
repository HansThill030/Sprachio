# Dia da migração: do Supabase para a Cloudflare

29/12/2026. Preparado e ensaiado. **Nada disto roda sem ordem escrita do dono.** Detalhes da ferramenta: DEPLOYMENT.md.

## O que já existe

| Peça | Estado |
|---|---|
| Banco `sprachio-producao-db` | criado, União Europeia, seis migrações, **vazio** |
| Cópias `sprachio-producao-copias` | R2 criado, União Europeia, privado, vazio |
| Worker `sprachio-producao` | só a configuração (`--env producao` no `wrangler.jsonc`). Não publicado, sem endereço |
| Site definitivo | `SITE=production node build.mjs`: sem avisos de teste, aberto ao Google. Recusa gerar sem `web/responsavel.html` |

## Ensaio no banco definitivo, 29/12/2026

Dados inventados, do tamanho da produção: 39 pessoas, 48 textos, 545 linhas. Depois, banco esvaziado.

| Pergunta | Resultado |
|---|---|
| Importa? | sim, 11 s |
| Está igual, linha por linha? | sim, 19 tabelas por SHA-256, 0 ligação quebrada |
| A conferência acusa uma linha mudada? | sim |
| Volta atrás? | sim, sobra 0 linha |
| Segunda carga? | sim, igual |
| Volta atrás depois que alguém trabalhou? | **recusa**, e nada se perde |
| Cópia diária volta? | sim, 30 tabelas, 2,5 s; a conta apagada não voltou |
| Marcador do D1? | sim, 4 s |
| Carga só da diferença? | sim, 0,5 s, igual linha por linha |
| Carga cortada no meio? | a conferência acusa; rodar o mesmo arquivo de novo termina |
| Carga por cima de quem já usa o sistema novo? | **recusa** |

O ensaio usou a API da Cloudflare. No dia, o `wrangler` faz o mesmo. Falta só o ensaio com o Supabase de verdade, que pede a senha do banco: ela fica no computador do dono.

## Ensaio do bloqueio e da volta, PostgreSQL descartável

`node test/migration.mjs`, com 47 pessoas inventadas e os mesmos gatilhos do banco real.

| Pergunta | Resultado |
|---|---|
| Fechar com 8 conexões gravando sem parar | toda gravação confirmada está na última exportação; nenhuma veio depois |
| O que o bloqueio pega | tabelas, funções que rodam como dono, esvaziar tabela, conta nova, troca de e-mail |
| O que continua | ler, e entrar com senha. **Entrar com Google para**: o Supabase regrava o nome do perfil |
| Voltar ao Supabase com trabalho novo no D1 | novidades, mudanças e exclusões voltam numa transação só, que também reabre o Supabase |
| Conta criada depois da troca | não vai sozinha: sai na lista `back-left.json`, com o que depende dela |
| Rodar a volta duas vezes | a segunda é recusada |

## Antes do dia

1. Backup do Supabase, com restauração testada.
2. Advogado: texto de privacidade e `web/responsavel.html`.
3. E-mail (Resend) funcionando: as senhas não vêm junto, e cada pessoa cria outra por e-mail.
4. Homologação aprovada por pessoas de verdade.
5. Criar o Turnstile do endereço definitivo; guardar `AUTH_SECRET`, Turnstile e e-mail como segredos do Worker, com `--env producao`.
6. Avisar as pessoas: senha nova, consentimento de IA pedido de novo, segundo fator de novo para a equipe.
7. Decidir o endereço. Sugestão: o mesmo de hoje.

## Ensaio geral, dias antes

    node scripts/migrate.mjs export ~/m1 && node scripts/migrate.mjs plan ~/m1
    npx wrangler d1 execute sprachio-producao-db --env producao --remote --file ~/m1/import.sql
    npx wrangler d1 export sprachio-producao-db --env producao --remote --output copia.sql && sqlite3 copia.db < copia.sql
    node scripts/migrate.mjs verify ~/m1 copia.db

O site atual segue aberto. Dado de verdade no D1 só depois do advogado.

## No dia

1. Supabase, SQL Editor: rodar `scripts/freeze.sql`. Se passar de 10 s esperando, desiste sozinho e nada muda: tentar de novo.
2. `export ~/m2`. Tem de dizer **"Supabase is frozen"**. Depois `plan ~/m2`, sem problema em `report.json`.
3. Guardar o marcador: `wrangler d1 time-travel info sprachio-producao-db --env producao`.
4. `migrate.mjs delta ~/m2 ~/m1` faz `delta.sql`, só com a diferença. Executar. Cortou? Executar de novo.
5. Copiar o D1 e rodar `verify ~/m2 copia.db`: tem de dizer **identical**. Senão, `reconcile ~/m2 copia.db` mostra cada linha, sem mostrar texto.
6. Publicar (DEPLOYMENT.md). Entrar com uma conta de cada papel.
7. Trocar o endereço. Conferir a cópia do dia seguinte no R2.

O Supabase **continua fechado para escrita** depois da troca. É isso que impede os dois de discordarem.

## Se der errado

| Quando | O que fazer |
|---|---|
| Antes de trocar o endereço | `scripts/unfreeze.sql`. Nada mudou lá |
| Depois, sem trabalho novo | voltar o endereço, `unfreeze.sql`, e `rollback.sql` no D1 |
| Depois, com trabalho novo | fechar o site novo, copiar o D1, `back ~/m2 copia.db`, ler `back-left.json`, rodar `back.sql` no Supabase, voltar o endereço |

O Supabase fica ligado, só para leitura, por 30 dias estáveis. Desligar pede outra ordem escrita.

## Enquanto os dois existem

Só um lado grava. Até o dia, o Supabase; depois, a Cloudflare. Não há sincronização ao vivo, de propósito: dois bancos aceitando escrita discordam sem ninguém notar.

**Limites:** voltar não leva senha, segundo fator nem consentimento de IA. Conta apagada a pedido depois da troca aparece em `erasedAccounts`: apagar também no Supabase.
