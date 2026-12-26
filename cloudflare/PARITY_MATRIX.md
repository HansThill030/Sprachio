# Paridade com a versão Supabase

"CI" = SQLite real e Chromium no GitHub Actions, com o código atual.
"No ar" = o que a versão publicada hoje tem. Ela é a anterior (`a485d0b`), ver MIGRATION_STATUS.md.

| Função | CI | No ar | Observação |
|---|---|---|---|
| Trainer: IVA 2, DSD I, DSD II | ok | ok, IA simulada | |
| Trainer Hub, tarefas e feedback | ok | ok | bug de `escapeHtml` corrigido na origem |
| Simulado DSD | sem conteúdo | sem conteúdo | os modelos só existem no banco Supabase, não no repositório |
| Correção livre por texto | ok | ok, simulada | |
| Correção livre por foto | ok | recusada | volta com a versão nova |
| Histórico, erros frequentes | ok | ok | lista não depende mais do CDN do gráfico |
| Vocabulário e revisão espaçada | ok | ok | |
| Rascunhos | ok | ok | |
| Turmas, atividades, entregas | ok | ok | excluir atividade só sem entregas |
| Correção manual, rubrica, aprovar, publicar | ok | ok | rubrica reorganizada, um campo por linha |
| Correção escolar por IA | ok, modelo dublê | simulada | sempre rascunho privado |
| Cadastro, confirmação, senha | ok | fechado sem e-mail | |
| Login Google | início e rejeição de retorno falso | não | falta credencial para o teste completo |
| Segundo fator | ok | ok | TOTP |
| Convites, contas, pedidos, IA por turma | ok | não | telas novas de administração |
| Baixar meus dados | ok | não | |
| Excluir conta | ok | não | o administrador executa o pedido do aluno |
| Armazenamento R2 | não se aplica | não se aplica | nenhuma função grava arquivo; fotos não são guardadas |
| PWA sem dado privado em cache | ok | ok | |
