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

O ensaio usou a API da Cloudflare. No dia, o `wrangler` faz o mesmo. Falta só o ensaio com o Supabase de verdade, que pede a senha do banco: ela fica no computador do dono.

## Antes do dia

1. Backup do Supabase, com restauração testada.
2. Advogado: texto de privacidade e `web/responsavel.html`.
3. E-mail (Resend) funcionando: as senhas não vêm junto, e cada pessoa cria outra por e-mail.
4. Homologação aprovada por pessoas de verdade.
5. Criar o Turnstile do endereço definitivo; guardar `AUTH_SECRET`, Turnstile e e-mail como segredos do Worker, com `--env producao`.
6. Avisar as pessoas: senha nova, consentimento de IA pedido de novo, segundo fator de novo para a equipe.
7. Decidir o endereço. Sugestão: o mesmo de hoje.

## No dia, cerca de uma hora

1. Fechar o site atual para escrita. Sem isso, o que for escrito depois da exportação se perde. O modo de fechar ainda precisa ser ensaiado numa cópia do Supabase.
2. `migrate.mjs export` e `plan`. Seguir só com `report.json` sem problema.
3. Guardar o marcador do D1. Importar. `verify` tem de dizer igual.
4. `wrangler deploy --env producao`. Entrar com uma conta de cada papel.
5. Trocar o endereço. Confirmar a cópia do dia seguinte no R2.

## Se der errado

| Quando | O que fazer |
|---|---|
| Antes de trocar o endereço | reabrir o site atual. Nada mudou lá |
| Depois, sem trabalho novo | voltar o endereço; `rollback.sql` limpa o D1 |
| Depois, com trabalho novo | voltar o endereço **deixa esse trabalho só no D1**. Copiar o banco antes e decidir à mão |

O Supabase fica ligado, só para leitura, por 30 dias estáveis. Desligar pede outra ordem escrita.

## Enquanto os dois existem

Só um lado grava. Até o dia, o Supabase. O D1 pode ser recarregado quantas vezes for preciso; cada carga traz mudanças, novidades e exclusões. Não há sincronização ao vivo, de propósito: dois bancos aceitando escrita discordam sem ninguém notar.
