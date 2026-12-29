# Paridade com a versão Supabase

**29/12/2026:** as telas mudaram. Os geradores de tarefa e simulado por IA saíram: entrou um acervo de 30 enunciados e 6 simulados próprios, que funciona sem IA. A correção de 5 a 8 critérios virou quatro pontos de estudo, de 0 a 4. A tabela abaixo é da versão anterior, que segue disponível para voltar.

Atualizado em 27/12/2026. "No ar" = jornada automática no site publicado, com IA real.

| Função | No ar | Observação |
|---|---|---|
| Trainer: IVA 2, DSD I, DSD II | ok | correção leva 10 a 32 s |
| Hub, tarefas e feedback | ok | alerta falso após 15 s na atividade corrigido |
| Correção livre por texto e por foto | ok | fontes manuscritas testadas; folha real não |
| Histórico, vocabulário | ok | |
| Rascunhos | ok | |
| Turmas, atividades, entregas | ok | excluir atividade só sem entregas |
| Correção manual, rubrica, aprovar, publicar | ok | |
| Correção escolar por IA | ok | sempre rascunho privado |
| Entrar, sair, segundo fator, recuperar senha por link | ok | |
| Convites, contas, pedidos, IA por turma | ok | |
| Relatórios de uso e de retenção | ok | portados agora, em `/admin-access` |
| Baixar dados, excluir conta | ok | |
| Cadastro e "esqueci a senha" por e-mail | fechado | falta a chave do Resend |
| Login Google | escondido | falta credencial |
| Simulado DSD | vazio | os modelos só existem no banco Supabase |
| Google Analytics | não portado | de propósito |
| R2 | sem uso pelo site | fotos não são guardadas |

Todas as 11 funções `public.sprach_*` do Supabase têm equivalente.
