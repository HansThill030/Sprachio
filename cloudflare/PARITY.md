# Paridade

"Local" = navegador local. "Remoto" = contrato da API no D1 real.

| Função | Local | Remoto | Observação |
|---|---|---|---|
| Cadastro, confirmação, login, sair, trocar senha | ok | ok | e-mail capturado; envio real falta |
| Login Google | não | não | não implementado |
| Segundo fator | ok | ok | TOTP no lugar do e-mail |
| Destino após login, sessão entre abas | ok | n/a | |
| Entrar em turma por código | ok | ok | |
| Criar turma, publicar e excluir atividade | ok | ok | |
| Entrega do aluno | ok | ok | |
| Revisão manual, aprovar, publicar | ok | ok | |
| Correção escolar por IA | simulada, só API | ok | exige lista de turmas |
| Prática A2, B1, C1 | ok | ok | IA simulada |
| Correção livre por texto | página abre | ok | envio não percorrido no navegador |
| Correção livre por foto | não | não | recusada também na função original |
| Simulado DSD | sem conteúdo | sem conteúdo | falta importar modelos |
| Histórico, erros, vocabulário, rascunho | ok | ok | gráfico testado com dublê |
| Remover aluno, mudar papel | só API | ok | telas não percorridas |
| Preferências e pedidos de privacidade | ok | ok | atendimento manual |
| PWA sem dados privados em cache | ok | n/a | |
