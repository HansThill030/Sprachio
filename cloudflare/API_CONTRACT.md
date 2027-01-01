# API `/api/v1`

Mesma origem, JSON, cookie de sessão. Toda escrita exige `Origin` igual ao do site. Erro: `{"error":"codigo"}`. Respostas nunca são guardadas em cache.
"2F" = professor/admin precisa do segundo fator.

| Rota | Quem | Antes (Supabase) |
|---|---|---|
| `GET auth/session` | todos | `auth.getSession`, papel em `perfis` |
| `POST auth/signup`, `verify-email`, `login`, `logout` | todos | `auth.signUp`, `signInWithPassword`, `signOut` |
| `POST auth/forgot`, `reset-check`, `reset` | todos | `resetPasswordForEmail`, `updateUser` |
| `GET auth/config`; `POST auth/google` | todos | `signInWithOAuth` |
| `POST auth/totp-enroll`, `totp-verify` | professor, admin | primeiro acesso: `{}` manda um código por e-mail, `{mailCode}` devolve a chave. Sem serviço de e-mail, `{}` devolve a chave |
| `GET perfis` | o próprio; professor vê seus alunos | REST |
| `GET turmas` (2F) | membro, dono, admin | REST |
| `POST turmas` (2F) | professor, para si | REST |
| `GET turma_membros` (2F) | o próprio, dono, admin | REST |
| `GET aufgabas_turma` (2F) | membro, dono | REST |
| `POST`, `DELETE aufgabas_turma` (2F) | dono; exclui só sem entregas | REST |
| `GET entregas_turma` (2F) | autor, dono da turma. Admin não | REST |
| `POST entregas_turma` | aluno membro, uma por tarefa | REST |
| `GET`, `POST historico`; `GET erros_aprendizagem`, `progresso_resumos` | só o próprio | REST |
| `GET`, `POST`, `DELETE rascunhos`; `GET`, `POST`, `PATCH vocabulario` | só o próprio | REST |
| `GET modellsaetze` | quem entrou | REST |
| `POST rpc/sprach_join_class` | aluno, 20 tentativas por dia. Só faz o pedido: `requested` | RPC |
| `POST rpc/sprach_class_requests` | dono da turma, segundo fator | RPC |
| `POST rpc/sprach_answer_request` | dono da turma, segundo fator; aceita ou recusa | RPC |
| `POST rpc/sprach_remove_member` (2F) | dono, ou o próprio aluno | RPC |
| `POST ai` | operações de `handler.mjs` | `gemini-proxy-v2` |
| `POST practice` | com consentimento. `{nivel, enunciado, texto}` ou `{images}`; as instruções para o modelo ficam no servidor, e um `prompt` é recusado | `gemini-proxy` |
| `GET export` | o próprio | pedido manual; inclui o registro da conta, sem o nome de outras pessoas |
| `POST admin/*` (2F) | admin | SQL manual |
| `POST admin/*` (2F), parte | administrador de instituição, só na dele | `users`, `user`, `teachers`, `invite*`, `class*` menos `class-ai`, `log`, `vinculo-encerrar` com os seis números. Resto: 403 |
| `POST admin/vinculo-encerrar` `{id}` | os dois | `saved`, `blocked` (ainda tem turmas), `unavailable` |
| `POST app/turma-criar` `{instituicao?}` | professor | sem vínculo: turma solta, como antes. Um vínculo: daquela instituição. Dois ou mais: precisa dizer qual (`institution_required`) |
| `POST auth/invite-accept` | quem tem conta e está dentro dela | convite de instituição: liga a conta que já existe. Sem entrar antes: `account_exists` |

## Telas novas: `POST app/<nome>`

| Quem | Nomes |
|---|---|
| todos com sessão | `avisos`, `avisos-vistos`, `conta`, `perfil-guardar`, `ia-guardar`, `exclusao-pedir`, `exclusao-cancelar` |
| aluno | `painel`, `tarefa`, `entregar`, `pedir-retorno`, `escrito`, `escrito-guardar`, `escrito-apagar`, `versoes`, `versao-guardar`, `pratica-guardar`, `pratica-avaliar`, `progresso`, `texto`, `cartoes`, `cartao-*`, `turma-pedir`, `turma-cancelar`, `turma-sair` |
| professor (2F), só as próprias turmas | `painel`, `entrega`, `correcao-guardar`, `versoes`, `versao-guardar`, `publicar`, `devolver`, `turma-criar`, `turma`, `turma-codigo`, `responder`, `desfazer`, `aluno`, `aluno-tirar`, `aluno-senha`, `atividade-*`, `analise` |

Toda chamada das telas leva `X-Conta`, a conta com que a página abriu. Sessão de outra pessoa: `409 account_changed`, nada é gravado e a página recarrega.

`escrito-guardar`, `escrito-apagar`, `correcao-guardar` e `entregar` recebem `aparelho`, `base` (a versão de onde partiu a edição) e, nas telas atuais, `revisao` (UUID). Com `revisao`, a versão também é conferida entre abas do mesmo navegador. `escrito-guardar` aceita `anterior` quando a aba continua a partir de uma revisão específica cujo recibo ainda está a caminho. Um conflito retorna `409 conflict` ao guardar ou descartar e `409 draft_conflict` ao entregar. A gravação confirmada retorna a versão em `em`. As rotas `versoes` e `versao-guardar` tratam as cópias preservadas da própria conta.

`entregar` confirma a entrega com `id`, `em` e `mesmo_texto`. Uma repetição identifica a entrega existente e preserva uma variante diferente em Versões guardadas. `pratica-guardar` confirma o `id` salvo em Progresso e uma repetição preserva o rascunho atual.

O texto que perde vai para `versoes`, só de quem escreveu, 30 dias, 20 por texto e 200 por pessoa: as mais velhas saem primeiro. `versoes` lista; `versao-guardar` põe de lado o texto que sai da tela; a chave `correcao:<entrega>` é só do professor daquela turma, senão `404`.

Cada código do autenticador abre **uma** ação: repetido, `401 invalid_code`.

`practice` recebe `texto` com `enunciado` (até 4.000 letras), ou `images` com pelo menos uma foto. Fora disso, `400`.

Fim da cota grátis da conta de IA: `429 daily_limit_reached`, não "tente daqui a pouco".

`entregar` e `publicar` podem ser repetidos: a segunda vez responde `repetida` e não grava de novo. Se o texto repetido for outro, `entregar` responde `outra` e guarda o segundo em `versoes`. Só uma resposta com `estado` conta como entregue ou publicado. `publicar` recebe `base`, a hora da última correção guardada que a tela conhece: se outro aparelho ou aba guardou outra depois, responde `409 draft_conflict` e não publica.

**Entrada:** `auth/invite-check`, `invite-accept`, `password-change`, `sessions-close`, `email-change`, `email-confirm`, `totp-change`. Cadastro aberto e entrada nova pelo Google ficam fechados, a não ser com `OPEN_SIGNUP=yes`.

**Administração:** `users`, `user`, `invite`, `invites`, `invite-resend`, `invite-cancel`, `invite-guardian`, `link`, `suspend`, `factor-reset`, `role`, `email`, `close-account`, `teachers`, `classes`, `class`, `class-ai`, `class-archive`, `class-reopen`, `class-transfer`, `log`, `requests`, `close-request`, `report`. Ação sem volta pede de novo o código de 6 números.

`GET /api/health` responde `{"ok":true}` e nada mais.

Funções PostgreSQL sem rota: `sprach_ai_usage_summary` e `sprach_privacy_retention_inventory` são relatórios de operador e ainda não foram portadas. `staging_new_profile` virou a criação do perfil na confirmação do e-mail.
