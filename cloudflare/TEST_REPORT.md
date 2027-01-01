# Relatório de testes

27/12/2026. Código publicado: commit `8356b1b`.

| Suíte | Onde | Resultado |
|---|---|---|
| Testes antigos, 10 arquivos | GitHub | passam |
| Contrato da API | GitHub, SQLite | 171/171 |
| **Contrato da API** | **Worker e D1 reais** | **170/170** (112 + 58), no commit `93ae8c1` |
| **Jornadas completas, IA real** | **site publicado** | **50/50** |
| **Carga, 30 a 500 alunos** | **site publicado** | 0 falhas com 30, 100 e 300; com 500, 0 depois da correção (COSTS.md) |
| Turnstile | site publicado | 5/5 |
| Navegador, Chromium com WCAG | GitHub | 85/85 |
| Android (Pixel 7), Firefox | GitHub | 52/52 cada |
| WebKit: desktop, iPhone 15, iPad | GitHub, macOS | 52/52 cada |
| **Safari de verdade**, macOS 27.2 | GitHub, macOS | 10/10 |
| Safari 26.5 em simulador, iPhone 17 e iPad | GitHub, macOS | 10/10 cada |
| Migração, PostgreSQL para D1 | GitHub | 22/22 |
| Mutação | GitHub | 38/38 detectadas |
| Falhas conhecidas em pacotes | GitHub | 0 |

O contrato no D1 real rodou um commit antes do publicado. A diferença é a repetição quando o banco está ocupado, com teste próprio no GitHub e provada na carga de 500.

No simulador, o teste preenche os campos por script: toques e teclado virtual não chegam sem tela. **Falta um dedo num iPhone de verdade.**

## Contas

Testados: expiração de sessão, link e segundo fator (12 h), uso único, revogação ao sair, trocar senha, mudar papel e suspender, recuperação de senha, repetição de código, limites por rede e pessoa. Google e envio de e-mail só com dublê, porque faltam credenciais.

## WCAG 2.2 AA

Automático em 11 páginas, tema claro e escuro: axe-core 4.11, largura de 320 px, espaçamento de texto, foco visível e não escondido. Corrigidos: contraste do verde, do vermelho e de atividade concluída, faixa da turma no tema escuro, links só por cor, foco atrás da barra fixa. **Não é conformidade certificada**: falta leitor de tela com uma pessoa.

## Conexão e PWA

- O pré-carregamento do PWA **nunca funcionou**: um arquivo repetido na lista anulava tudo. Corrigido.
- Conexão parada: a página guardada abre em 6 s, em vez de nunca.
- Sem rede: página legível; rede de volta: continua dentro. Sessão sobrevive a fechar o navegador.
- Envio cortado: o texto fica na tela e nada é dado como entregue.

IA: AI_QUALITY.md.

## Defeitos que só o site real mostrou, todos corrigidos

1. Correção escolar falhava 3 de 3: o modelo errava um nome de campo e escrevia texto longo demais. Agora o formato é imposto.
2. Registros da Cloudflare guardavam IP, cidade e CEP. Desligado.
3. Sessão guardava IP e navegador. Removido.
4. Botões visíveis antes de funcionar: entrar em turma, login, abas da correção livre.
5. Alerta falso de "atividade não carregada" depois de 15 s.

## Não testado

Login de uma pessoa com Turnstile ligado, Google e e-mail reais, leitor de tela, aparelho físico, folha manuscrita real, acesso a partir do Brasil, dados reais, a ferramenta de migração contra um Supabase de verdade.

## 29/12/2026, commit `fe2c812`

| Teste | Onde | Resultado |
|---|---|---|
| Contrato, inteiro e em duas metades | GitHub | passou |
| Navegador, Chromium | GitHub | 87/87 |
| Android (Pixel 7), Firefox | GitHub | passaram |
| Migração: 18 provas sem login, mais as de login no GitHub. Inclui recarga com mudanças e exclusões, e importação cortada no meio | local e GitHub | passou |
| Cópia diária, volta, contas excluídas, avisos, limites e repetição de e-mail | local e GitHub | passou |
| Regras quebradas de propósito | GitHub | 44/44 pegas |
| Pontuação do teste de IA | GitHub | passou |
| Cópia diária no site publicado, pelo agendador da Cloudflare | homologação, 29/12 11:12 UTC | arquivo no R2, 30 tabelas, contagens iguais às do banco |
| Safari de verdade, simuladores de iPhone e iPad, WebKit | GitHub, macOS | passaram no commit `b2887d9`, que só muda documentos |

Revisão independente do código novo: 13 falhas achadas e corrigidas antes de publicar. As principais: cópia antiga trazia de volta conta excluída; retenção de 31 dias em vez de 30; cadastro falso podia gastar a cota de senhas; convite dizia "enviado" sem ter saído.

**Falta:** Resend de verdade, em Gmail e Outlook.

## Ensaio de cópia, exclusão e volta no ambiente real, 29/12/2026

Homologação, com duas pessoas inventadas. O agendador da Cloudflare fez a rotina sozinho às 12:18 UTC.

| Pergunta | Resultado |
|---|---|
| A cópia sai? | sim, 23 linhas, 30 tabelas |
| Guarda 30 dias? | cópias de mentira com 31 e 30 dias sumiram; a de 29 ficou |
| O aviso sai quando falta cópia? | sim: "Falta a cópia de segurança de ontem", no registro da Cloudflare |
| Dá para voltar? | sim, num D1 novo: 30 tabelas, contagens e linhas iguais, 0 ligação quebrada. O programa `restore.mjs` leu o mesmo arquivo e aprovou |
| Quem foi apagado volta? | **não.** A cópia tinha 5 linhas da pessoa; depois da volta, 0. A outra pessoa ficou inteira, com acentos |
| O banco restaurado bate com o vivo? | sim, tabela por tabela |

A exclusão foi feita com os mesmos comandos do programa, não pela tela do administrador. A tela é coberta pelo teste de contrato. O banco temporário, as pessoas e as cópias de mentira foram removidos.

**Limite:** o aviso só chega por e-mail quando o Resend e `ALERT_EMAIL` existirem. Até lá, fica no registro da Cloudflare, por poucos dias.

**Teste instável: causa achada e tirada, 29/12.** Não era o site. Eram duas corridas no próprio teste:

- ele saía do Hub antes de o Hub terminar de carregar; numa máquina lenta, a resposta atrasada virava "erro";
- depois de simular a internet parada, esperava 26 s fixos; os pedidos presos às vezes duravam mais e ocupavam o caminho.

**Prova:** com a resposta da turma atrasada em 4 s de propósito (`LATE=4000`), o teste antigo falhou em 3 de 3 e o novo passou. A falha repetida foi a segunda. A primeira eu deduzi do erro registrado e do código; não a repeti sozinha. Sem atraso, o novo passou 3 de 3 no Chromium; com atraso, também no Firefox. O teste novo espera o Hub acabar e sai da página antes de religar a internet.

**Um defeito de verdade apareceu no caminho:** com a internet parada, o site esperava a sessão sem fim e sem dizer nada. A versão nova desiste em 10 s e mostra "Não foi possível verificar sua sessão", com o botão de tentar de novo. O teste cobre isso.

**WebKit de mesa, mesma simulação, 29/12:** falhou uma vez (52 de 53) logo depois de religar a internet; iPhone e iPad passaram na mesma rodada. Causa provável, não provada: pedidos presos pelo servidor de teste por até 25 s. Agora ele os solta quando a internet volta, como numa rede de verdade.

## Ensaio da migração no D1 definitivo, 29/12/2026

Resultados em [MIGRACAO.md](MIGRACAO.md).

## Rodada de 29/12/2026, noite, commit `c7198aa`

| O quê | Resultado |
|---|---|
| Regras quebradas de propósito | 49 de 49 percebidas |
| Migração: carga parcial, cortes, bloqueio com 8 conexões gravando, volta | todas; ver MIGRACAO.md |
| Chromium, Firefox, Pixel 7 | tudo passou, com acessibilidade nos dois temas |
| WebKit de mesa, iPhone e iPad; Safari no Mac e nos simuladores | tudo passou, mesmo commit |

**Defeitos achados e consertados:** a correção mostrava o total que a IA dizia, sem conferir a soma; uma resposta sem nível ou sem pontos virava correção no histórico; na correção livre, recarregar a página perdia o texto, e "Nova correção" limpava mesmo sem o histórico confirmar.

**WebKit de iPhone, uma falha em 29/12:** logo depois do segundo fator, a página do professor pediu login de novo. Passou no WebKit de mesa, no iPad e no Safari na mesma rodada. Causa provável, não repetida: o navegador saiu da página antes de guardar a sessão nova. Agora a página confere a sessão antes de sair.

## Rascunhos e Penpot, 30/12/2026, commit `414b35b`

| O quê | Resultado |
|---|---|
| Regras do servidor; rotas das telas; migração | 212 de 212; 85 de 85; 38 de 38 |
| Regras quebradas de propósito | 75 de 75 percebidas |
| Jornada no Chromium; axe em 41 páginas, dois temas | 62 de 62; nada achado |
| Pixel 7; Firefox | 57 de 57; 56 de 56 |
| WebKit de mesa, iPhone e iPad | 56 de 56 cada, depois de um conserto: uma resposta cortada pela troca de página virava lista vazia |
| Safari no Mac, iPhone e iPad simulados | 12 de 12 cada |
| Site publicado contra o pacote; Turnstile; CSP | 9 de 9 |
| SQL novo no banco da homologação, com um rascunho de teste apagado em seguida | certo |

Testes novos: a página de uma pessoa não grava na conta de outra; sair numa aba fecha as outras; dois aparelhos no mesmo texto, um deles sem internet, e a pessoa escolhe; entregar não apaga texto mais novo de outro aparelho; abrir um rascunho não grava nada; aceitar e recusar pedidos na página da turma; fim da cota da IA dito como tal.

Site contra o arquivo do Penpot, textos iguais com o mesmo estilo e lugar: Início 14 e 13 de 14; Retorno 15, 12 e 13 de 15; Escrever 4 e 2 de 5; Correção 13 de 17 e 17 de 21; Turma 13 de 20 (antes, 0 de 5); Entrar 5 de 7; Conta 3 de 10 (o site tem menu ao lado). O resto é conteúdo de exemplo e as diferenças listadas em ETAPA_3_REDESIGN.md, seção 11.

**Não testado:** as jornadas com login no endereço publicado, porque o Turnstile fica ligado; são feitas com o mesmo código nos testes. O Penpot aberto: sem conexão neste dia.

## Telas novas, 30/12/2026, commit `a1a56cd`

| O quê | Resultado |
|---|---|
| Regras do servidor | 211 de 211 |
| Rotas das telas novas | 79 de 79 |
| Regras quebradas de propósito | 70 de 70 percebidas |
| Migração do Supabase, cópia diária, volta | todas |
| Chromium, jornada inteira de aluno, professor e administrador | 54 de 54 |
| axe, WCAG 2.2 AA e boas práticas, 41 páginas, claro e escuro | nada achado |
| Largura de 320 px (página a 400%) | sem rolagem para o lado |
| Firefox; Pixel 7; WebKit de mesa, iPhone e iPad | tudo passou |
| Safari no Mac, simuladores de iPhone e iPad | 12 de 12 cada |
| Versão antiga com o banco novo (volta de código) | 182 de 184; os 2 que faltam dependem da biblioteca de login real e falham igual sem a mudança |

A jornada vai do convite à exclusão da conta: convite, idade, autorização, turma, atividade, escrita sem internet, entrega com resposta perdida, correção, retorno, correção do retorno, simulado com relógio, cartões, dados, segundo fator, suspensão, transferência e arquivo de turma.

**Defeitos que os testes acharam, consertados:** sair do simulado não saía; um texto já entregue podia voltar como rascunho; o professor podia cair em páginas de aluno; uma parte da página que não carregava dava "algo deu errado" e o botão não resolvia; a administração sumia com a página ampliada a 400%.

**No site publicado:** cada arquivo igual ao do commit; Turnstile recusa pedido sem resposta e com resposta inventada; a conferência carrega no Chromium e no WebKit; nenhuma quebra da política de segurança; nenhum erro nos registros. Logo depois da primeira publicação, uma página abriu vazia uma vez: agora ela avisa e oferece abrir de novo.

**Comparação com o Penpot:** ETAPA_3_REDESIGN.md, seção 11.

**Gemma real:** não testado nesta rodada. A cota grátis da Cloudflare, gasta em 29/12, ainda respondia "esgotada" às 00:17 UTC de 30/12, embora a documentação diga que vira às 00:00. Por isso o segundo pedido automático vai ao ar desligado.

**Não testado:** pessoas de verdade, leitor de tela, aparelho de verdade, folha escrita à mão por aluno. No site publicado, nenhuma jornada com login: o Turnstile fica ligado.

## 30/12/2026, commit `39a4535`

| Teste | Onde | Resultado |
|---|---|---|
| Regras do servidor; rotas das telas | GitHub | 219/219; 105/105 |
| Migração; cópia diária | GitHub | 38/38; passou |
| Regras quebradas de propósito | GitHub | 92/92 percebidas |
| Jornada, Chromium com axe | GitHub | 79/79 |
| Firefox; Pixel 7 | GitHub | 70/70; 71/71 |
| WebKit de mesa, iPhone, iPad; Safari real e simuladores | GitHub, macOS | 70/70 cada; tudo |
| Suíte independente | GitHub, Chromium, Firefox, WebKit | 10/10 cada |
| Suíte independente no site publicado, só leitura | GitHub | 2/2, em Chromium e WebKit; carga em 0,7 s, em 4G lento simulado 1,4 s, salto de tela 0,004 |

A suíte veio da revisão de 30/12, feita por outra pessoa sobre um commit anterior. O que lá só era medido aqui é exigido. As nove corridas foram rodadas também no código de antes: sete falhavam.

**Continua sem teste:** entrar no site publicado (o Turnstile barra robô, de propósito), Resend e Google reais, aparelho na mão, leitor de tela com uma pessoa. **Não conta como aprovado:** conteúdo de alemão e questões de lei.

### Gemma real, 30/12, 20:11 UTC

`@cf/google/gemma-4-26b-a4b-it`, um texto inventado de 36 palavras (A2). As funções `practiceRequest`, `answer` e `tidy` do commit `39a4535`, chamadas pela API da Cloudflare, fora do Worker. Os dois atrasos de 0,3 s, a falta de cota e a recusa foram provocados.

| Caso | Pedidos | Respostas entregues | Tempo |
|---|---|---|---|
| normal | 1 | 1 | 9,4 s |
| segundo pedido depois de 0,3 s | 2 | 1 | 5,0 s |
| sem cota para o segundo | 1 | 1 | 5,7 s |
| primeiro recusado por serviço cheio | 2, só o segundo chegou ao modelo | 1 | 7,9 s |

Nos quatro: JSON válido, todos os campos, 16 de 16 trechos iguais ao texto. Gasto: uns 69 neurons, perto de 14 por pedido. Neste teste o pedido perdedor não foi cortado: ele também gastou. Depois disso `AI_SECOND_REQUEST=yes` foi ao ar. **Não provado aqui:** um atraso de verdade e a qualidade do alemão, que espera um professor.

### Gemma real, foto e correção escolar, 30/12, 20:31 UTC

Mesmo modelo e mesma via, com os textos de instrução, o limite de saída e o esquema JSON da versão 45. Um pedido de cada.

| Caso | Resultado | Tempo | Gasto |
|---|---|---|---|
| Folha `test/handwriting/kalam.jpg` (letra de fonte, não de pessoa) | igual ao gabarito, palavra por palavra, com o erro do aluno mantido | 2,3 s | 7 neurons |
| Correção escolar, texto inventado A2 com 4 erros | JSON válido, 7 de 7 campos, os 4 erros achados, 4 de 4 trechos iguais ao texto, nenhum erro inventado | 6,4 s | 15 neurons |

## 30/12/2026, commit `55b3fee`, versão 46

Muda só o Worker: um teto de IA por dia que a homologação pode baixar. Os arquivos das telas são os mesmos da versão 45, conferido no pacote.

| Teste | Onde | Resultado |
|---|---|---|
| Regras do servidor; rotas das telas | GitHub | 220/220; 105/105 |
| Regras quebradas de propósito | GitHub | 93/93 percebidas |
| Migração; cópia diária e avisos; jornada no Chromium; suíte independente | GitHub | passou |
| Firefox; Pixel 7 | GitHub | passou |
| WebKit, iPhone, iPad, Safari real e simuladores | GitHub, macOS | passou, na segunda vez: na primeira não havia máquina livre |
| Site publicado: arquivos, Turnstile, política de segurança | GitHub | passou; nenhum erro no registro do Worker |

Na versão 45 a suíte independente falhou uma vez, na saída pela tela do segundo passo. Era o teste: lia a página no meio da troca. Agora ele espera. Passou três vezes seguidas aqui e no GitHub.

**Rascunhos, seguindo o roteiro do iPhone:** fechar no meio, escrever sem internet, voltar, dois aparelhos, juntar e recuperar uma versão. No Chromium, no servidor local: nenhuma frase perdida.

**Continua sem teste:** o caminho inteiro com login e IA no site publicado, que o Turnstile fecha a robôs. É o roteiro do dono, num iPhone de verdade.

## 31/12/2026, commit `674fd62`, versão 47

Junta a revisão `700a49b` do Codex (rascunhos, recibos, cache) e fecha o que a auditoria da versão 44 deixou. Telas, cores, IA e migrações: iguais.

| Teste | Onde | Resultado |
|---|---|---|
| Regras do servidor; rotas das telas; rascunhos (`test/drafts.mjs`) | GitHub | 220/220; 114/114; passou |
| Regras quebradas de propósito | GitHub | 97/97 percebidas |
| Migração; cópia diária; site definitivo e cache | GitHub | 38/38; passou; passou |
| Jornada, Chromium com axe | GitHub | 81/81 |
| Suíte independente, com 26 corridas | GitHub, Chromium, Firefox, WebKit | 27/27 cada |
| Firefox; Pixel 7; WebKit, iPhone, iPad, Safari real e simuladores | GitHub | passou. O Safari no commit `894cfb1`, com os mesmos arquivos de site |
| Site publicado: arquivos, Turnstile, política de segurança; suíte só leitura | GitHub | 9/9; 2/2, em Chromium e WebKit |

**O que a revisão do Codex resolvia, conferido com teste que falhava na 46:** aba que dormiu escrevia por cima; repetir um envio apagava o rascunho novo; resposta sem recibo contava como guardado.

**O que ela trazia de volta ou deixava aberto, corrigido por cima, cada um com teste:**

| Caso | Agora |
|---|---|
| Resposta perdida ao guardar: o próprio texto parecia de outro aparelho, no aluno e no professor | o mesmo envio repete até ter recibo |
| Texto terminado depois de uma falha: o rascunho velho voltava (CDX-01) | o último texto sobe antes de terminar ou entregar |
| Prova recém-começada: conflito falso nas primeiras palavras | a prova vazia já nasce com revisão |
| Duas abas sem internet, ou no mesmo instante: um dos textos sumia | os dois ficam, um em Versões guardadas |
| Simulado da turma mudado em outro aparelho (NOVO-V44-05): a entrega parava sem dizer por quê | os dois textos lado a lado, e a pessoa escolhe |
| Versões guardadas sem limite por pessoa (NOVO-V44-01) | 200 por pessoa, 20 por texto, 30 dias |
| Relógios e ouvintes de telas antigas (NOVO-V44-03) | param ao entregar, ao acabar o tempo e ao desenhar o texto de novo |
| Página seguinte lida antes de o texto chegar (CDX-01) | espera o envio que está a caminho |
| Botão que falhava calado, como descartar a prova | aviso na tela |
| Nível mudado no Perfil não valia no Acervo (CDX-03) | vale |

## 31/12/2026, commit `5987ded`, versão 48

As cinco pendências que restavam da auditoria da versão 44, conferidas na 47. Só o que estava aberto mudou. Telas, cores, IA e migrações: iguais.

| Item | Na versão 47 | Agora |
|---|---|---|
| V44-02, papel ao guardar versões de correção | aberto: qualquer pessoa com conta guardava uma "versão de correção". Só ela via; não havia vazamento | só quem corrige aquele texto guarda. Para os outros, 404 |
| V44-04, correções em dois aparelhos | aberto só ao publicar: publicar apagava, sem aviso, a correção guardada noutro aparelho | não publica; mostra as duas e a pessoa escolhe |
| V44-06, relógios antes de operações assíncronas | aberto na prova: o tempo podia acabar no meio da entrega e trocar a página | o relógio para antes; se a entrega falha, volta a andar com o tempo certo |
| CDX-05, sair sem internet | aberto: a conta continuava legível no aparelho | os textos saem do aparelho e a conta fecha, também nas outras abas. A sessão no servidor acaba quando a internet volta |
| Aviso "outro aparelho" | não falava de abas | "outro aparelho ou aba" |

| Teste | Onde | Resultado |
|---|---|---|
| Regras do servidor; rotas das telas; rascunhos | GitHub | 220/220; 118/118; passou |
| Regras quebradas de propósito | GitHub | 100/100 percebidas |
| Jornada; Pixel 7; Firefox | GitHub | passou |
| Suíte independente, com 31 corridas | GitHub, Chromium, Firefox, WebKit | 32/32 cada |
| WebKit, iPhone, iPad, Safari real e simuladores | GitHub, macOS | passou |
| Site publicado: arquivos, Turnstile, política de segurança; suíte só leitura | GitHub | 9/9; 2/2; nenhum erro no Worker |

O Safari achou uma falha na primeira tentativa: sem internet, a outra aba ficava com a conta na tela. Corrigida antes de publicar.

**Limites:** sem internet, a sessão no servidor continua válida até a conexão voltar. Quem fecha uma janela privada antes disso não termina a saída; a sessão acaba no prazo dela. O caminho com login no site publicado continua sem teste automático, porque o Turnstile o fecha a robôs.

## 31/12/2026, commit `7c35a4e`, versão 49

Privacidade, saída sem internet, permissões, simulados e limites da IA, conferidos na 48. O relatório da auditoria da 48 não chegou aqui: a lista abaixo é desta conferência. Cada falha foi provada na 48 com um teste antes do conserto. Telas, cores, modelo de IA e banco: iguais.

| Área | Na versão 48 | Agora |
|---|---|---|
| Privacidade | Depois de excluir a conta, o nome do aluno ficava nos avisos do professor, até 120 dias | sai junto. Um teste procura a pessoa em todas as tabelas |
| Privacidade | Quem passava a turma adiante ainda lia versões de correção com trechos dos alunos, pela API e no arquivo de dados | não lê mais |
| Privacidade | Sessão vencida deixava no aparelho cópias de textos que o site já tem | saem. Fica só o que ainda não subiu |
| Privacidade | Telefones escritos como na Alemanha (`0176 12345678`) passavam para a IA | saem do texto |
| Conta | Um pedido de troca de e-mail feito por outra pessoa continuava valendo depois de trocar a senha. Dormente: precisa do e-mail ligado | senha nova cancela o pedido |
| Sair sem internet | Com wifi sem internet, a saída não terminava sozinha | tenta a cada 15 segundos |
| Sair sem internet | Com a memória do aparelho cheia, a saída pendente era esquecida | a memória é limpa antes de anotar |
| Sair sem internet | Duas abas terminando a saída juntas: uma podia reabrir a conta por um instante | as duas fecham |
| Sair | O botão Voltar do navegador podia mostrar a página da conta | a página fecha e recarrega |
| Permissões | O professor reabria uma turma arquivada; pela API ela aceitava texto, tarefa e IA da escola | nada disso, só o administrador reabre |
| Simulados | Recarregar a página devolvia até 30 segundos, quantas vezes a pessoa quisesse | o tempo é guardado ao sair |
| Simulados | Simulado devolvido pelo professor aparecia como entregue; o aluno não tinha como refazer | mostra o recado e abre de novo, com o texto e o relógio inteiro |
| Limites da IA | `AI_DAILY_NEURONS` em `0`, ou com erro de digitação, liberava o máximo | zero desliga |
| Limites da IA | Um professor podia gastar o dia inteiro da homologação | no máximo metade |
| Limites da IA | Pedido sem resposta no tempo quase não contava | conta inteiro para o site, não para a pessoa |

| Teste | Onde | Resultado |
|---|---|---|
| Regras do servidor; rotas das telas; rascunhos | GitHub | 224/224; 128/128; passou |
| Regras quebradas de propósito | GitHub | 112/112 percebidas |
| Jornada; Pixel 7; Firefox | GitHub | passou |
| Suíte independente, com 39 corridas | GitHub, Chromium, Firefox, WebKit | 40/40 cada |
| WebKit, iPhone, iPad, Safari real e simuladores | GitHub, macOS | passou |
| Site publicado: arquivos, Turnstile, política de segurança; suíte só leitura | GitHub | 9/9; 2/2; nenhum erro no Worker |

**Preparado, à espera do dono:** e-mail pelo Resend, segundo administrador, publicação automática da homologação. O segundo administrador foi ensaiado do começo ao fim com pessoa inventada. O envio real pelo Resend e a publicação automática não: dependem das chaves.

**Limites:** texto que não subiu de quem teve a sessão vencida fica no aparelho até a mesma pessoa entrar, para não se perder. O relógio do simulado é do aparelho: é treino, não prova oficial.

## 31/12/2026, commit `8375aca`, versão 53: marca C3

Kit do dono integrado inteiro: logo claro e escuro, `favicon.svg`, `favicon.ico`, ícones de 180, 192 e 512, dois com margem, página inicial, 14 e-mails.

| Teste | Onde | Resultado |
|---|---|---|
| Logo em 320, 390, 768 e 1440 px, tema do aparelho e tema fixado, 5 páginas: um `h1`, imagem certa, proporção, nada passa da borda, nenhum erro | GitHub, Chromium, Firefox, WebKit | 16/16 |
| Ícones do tamanho que dizem; logo guardado para abrir sem internet | os mesmos | passou |
| 14 e-mails em 320, 390 e 680 px, claro e escuro: contraste de 4,5:1, nada passa da borda | os mesmos | passou |
| Convite até a conta aberta; senha nova até entrar com ela; link usado não vale de novo. O pedido ao Resend é lido na porta: logo dentro da mensagem, nada externo | os mesmos | passou |
| Suíte independente completa | os mesmos | 62/62 cada |
| Regras do servidor; rotas; mutação; jornada com axe | GitHub | 224/224; 128/128; 112/112; 81/81 |
| Pixel 7, iPhone, iPad, Safari real e simuladores | GitHub | passou |
| Site publicado: arquivos iguais ao commit, Turnstile, política de segurança; suíte só leitura | GitHub | 9/9; 2/2 |

**Achado ao conferir a versão 52 no ar:** um navegador que abriu o site no minuto da troca guardou `main.js` velho com o resto novo, e ficou assim. O defeito vinha das versões anteriores. Agora cada arquivo é conferido por SHA-256 antes de guardar; o teste falha no código antigo.

**Resend de verdade, 31/12:** convite das 17:07 UTC recusado (`mail 401`), antes da chave certa. Chave posta às 17:12. Convite das 17:28 aceito pelo Resend: resposta de enviado, nenhuma falha registrada. **Não provado:** a chegada na caixa, a senha nova com envio real (o Turnstile barra robôs, e fica ligado), a aparência em Gmail, Outlook e iPhone.

**Penpot:** nenhuma sessão ligada. O arquivo do design system ganhou a página da marca: 12 componentes, 6 cores, um grupo de tokens, página inicial em celular e computador, claro e escuro. O que já existia ficou igual, byte a byte, fora a lista de tokens. Conferido com as regras do Penpot, **não aberto no Penpot**.

## 01/01/2027, ramo `preparo/alertas`, commit `2d60c2f`: **não publicado**

**E-mail de verdade, 31/12, conferido pelo dono na caixa dele:** convite, senha nova, aviso de senha trocada. O registro do Worker combina: convite aceito 21:56 UTC, senha nova 21:58 UTC, nenhum `mail_failed` depois da chave certa.

| Teste | Resultado |
|---|---|
| O que o dono guarda no Worker vai junto: texto comum vira segredo, segredo vem da versão no ar, falta de um para tudo, valor nunca impresso, nenhum endereço de caixa pessoal no repositório | passou |
| Aviso de teste: só administrador com segundo fator, um a cada 10 minutos, só para o dono, endereço fora da resposta, do Registro e do log; desligado e recusado dizem a verdade | passou |
| Regras do servidor; rotas; mutação; jornada com axe | 227/227; 128/128; 114/114; 81/81 |
| Suíte independente em Chromium, Firefox e WebKit | 63/63 cada |
| Pixel 7, iPhone, iPad, Safari real e simuladores | passou |

**Não provado:** a entrega do aviso na caixa do dono, e a passagem de `ALERT_EMAIL` a segredo na Cloudflare de verdade. As duas pedem uma publicação, e a homologação está em auditoria.

## 01/01/2027, candidata, ramo `preparo/v55`, commit `1b02171`

Doze pontos pedidos pelo dono depois da auditoria da versão 53. O relatório da auditoria não estava disponível: a lista dele guiou o trabalho, e o sentido de dois pontos foi deduzido (marcados com *). Cada teste novo falha no código da versão 54 e passa no da candidata. O número 55 é só o nome do ramo: o dono já gerou as versões 54 a 59 mudando a configuração no painel.

| Ponto | Antes | Agora |
|---|---|---|
| Sair sem internet | a página Conta não abria, e o botão mora nela | toda página de falha de uma conta aberta tem "Sair da conta" |
| Sair com duas abas | perguntas abertas e fotos ficavam na outra aba; um simulado aberto lá podia voltar ao aparelho | tudo sai: perguntas, fotos, relógios, texto lido em voz alta; nada novo é gravado |
| Tarefa encerrada no meio | recado genérico; relógio do simulado voltava a andar; o texto não aparecia | a página diz o que houve, mostra o texto e deixa apagar; vale também para tarefa apagada e texto devolvido |
| Relógio e duas versões | o tempo corria durante a escolha | o relógio para e o campo trava até a escolha |
| Vida dos rascunhos* | rascunho de tarefa apagada ficava escondido; cópia velha ficava no aparelho; começar um simulado podia cobrir o começado em outro aparelho | aparece em Atividades; a cópia sai; nunca cobre |
| Acúmulo de funções | cada redesenho da correção prendia a tela anterior; cada visita à entrada pendurava outra conferência contra robôs | 8 redesenhos: 8 presas antes, 0 agora; 5 conferências antes, 1 agora |
| Lateral da correção* | os pontos sumiam ao rolar um texto longo no computador | ficam à vista. O menu continua: é o desenho aprovado (ETAPA_3_REDESIGN.md, "Menu ao corrigir no computador") |
| Título Praticar | nome da página repetido num bloco do Início | o bloco chama-se "Por conta própria" |
| Avisos | desfazer que não valia apagava o aviso; abrir a lista marcava como visto o que chegou depois | apaga só o seu, e só se valeu; conta só o que estava na página |
| Aparelho cheio | o texto ficava só na página, e a página dizia o contrário | cópias que o site tem dão lugar ao texto; se não couber, a página diz e o navegador pergunta antes de fechar |
| Limite nos links | sem limite próprio | 300 em 15 minutos por rede, para convite, senha nova, e-mail novo e confirmação; 5 reenvios por caixa |
| Link na barra de endereço | ficava até terminar | sai antes do primeiro pedido ao site; recarregar e tentar de novo continuam funcionando |

| Teste | Resultado |
|---|---|
| Regras do servidor; rotas; mutação; jornada com axe | 229/229; 131/131; 120/120; 81/81 |
| Suíte independente em Chromium; Firefox; WebKit | 81/81; 80/80; 80/80 (a conferência contra robôs só se imita no Chromium) |
| Pixel 7, iPhone, iPad, Safari real e simuladores | 73/73; 72/72 cada; passou |
| Marca C3, 14 e-mails, aparelho que só guarda versão inteira | sem mudança; testes passam |

Não mudou: critérios e enunciados, IA, banco (nenhuma migração), infraestrutura. **Não provado:** aparelho real, e o Turnstile verdadeiro com a limpeza nova (aqui, com um de mentira no Chromium).

**Achado pela própria bateria, no Safari:** com o aparelho cheio e a conta fechada em outra aba, uma resposta atrasada fazia o navegador perguntar "sair do site?" e a página ficava vazia. Corrigido e repetido 15 vezes no Mac. O simulador do iPhone caiu uma vez ("invalid session id"); só esse trabalho foi repetido, e passou.

## 01/01/2027, 16:08 UTC: versão 60 na homologação

Autorizada pelo dono. Código `1abc95c`: o `1b02171` acima mais duas travas pedidas na autorização. **IA:** cota zero. **Aviso de teste:** só existe onde `ALERT_TEST` vale `yes`, isto é, na homologação, para administrador com segundo fator. Testes completos de novo: 121/121 mutações, 81/81, 80/80 em Firefox e Safari, 73/73 Pixel 7, 72/72 iPhone e iPad, simuladores.

| Conferido no site publicado | Resultado |
|---|---|
| 53 arquivos contra o pacote, SHA-256 | iguais |
| Lista de conferência do aparelho (26 arquivos) | iguais |
| Credenciais e recursos da 59 | todos presentes; cabeçalhos idênticos |
| E-mails, marca, service worker, migrações, acervo | mesmos arquivos da versão 53 |
| Correções do Codex (`700a49b`) | dentro do histórico; testes CDX passam |
| Turnstile | aparece; entrar e recuperar senha sem ele: recusado |
| Google | o Google aceita o endereço de volta; PKCE S256 e `state` presentes. Nenhuma conta entrou |
| Link de convite inventado | sai da barra na hora; "Convite vencido" |
| Sem conta: administração, aviso de teste, painel, IA | 401 |
| Cadastro aberto | 403, só por convite |

**Não conferido no site publicado, porque pede uma pessoa dentro da conta:** os pontos de dentro (rascunhos, relógio, duas abas, correção), recuperação até o fim, segundo fator. Foram testados com os mesmos arquivos, no servidor de teste.

**Visto uma vez:** um navegador com a versão antiga guardada abriu no segundo da troca e parou em "Carregando…". Recarregar resolveu. PENDENCIAS, V4.

## 01/01/2027: dez testes do dono na homologação

Feitos à mão pelo dono, todos aprovados. A hora vem do banco de teste (só datas e tipos, sem ler texto nenhum). A versão 60 entrou às **16:08:46 UTC**, no meio dos testes.

| # | Teste | Rastro no banco, UTC | Versão no ar |
|---|---|---|---|
| 1 | Prática e rascunhos | 15:50 a 15:53 | 59 |
| 2 | Persistência entre sessões | sem hora própria | 59, pela ordem |
| 3 | Sincronização entre aparelhos | sem hora própria | 59, pela ordem |
| 4 | Sem internet | sem hora própria | 59, pela ordem |
| 5 | Edição ao mesmo tempo | 16:02, duas versões guardadas | 59 |
| 6 | Ciclo de uma atividade | 16:04 a 16:06: pedido, aceite, entrega, dois retornos | 59 |
| 7 | Simulado com relógio | 16:12, rascunho da prova | 60 |
| 8 | Segurança e permissões na tela | 16:13 a 16:15, entradas | 60, pela ordem |
| 9 | Turmas | 16:13, aluno tirado da turma | 60; o aceite foi na 59 |
| 10 | Sair da conta | 16:14 a 16:15, entradas novas | 60, pela ordem |

**Não dá para dizer que os dez valem para a versão 60.** Os seis primeiros quase certamente rodaram na 59. Os dez cenários também estão nos testes automáticos, que passaram no código da 60. Repetir à mão do 1 ao 6 na próxima versão fecha a dúvida.

**Google com conta real:** há uma conta Google ligada em 01/01, 00:30:25 UTC, com uma sessão criada no mesmo segundo. O login real funcionou nessa hora, na versão 58. Não foi repetido na 60.

## 01/01/2027: duas frentes, nada publicado

### Estabilização da V60, ramo `preparo/v60-estabilizacao`, commit `74bf611`

| Conferência | Resultado |
|---|---|
| Testes no GitHub: rotas, telas, Firefox, Pixel 7, Safari, iPhone, iPad, simuladores | todos verdes |
| Regras quebradas de propósito | 123 de 123 percebidas |
| Seta de voltar | 23 caminhos, aluno e professor, clicados: todos chegam, sem recarregar. No código da 60 o teste falha no primeiro |
| Arquivos de duas versões misturados | a página abre de novo sozinha; se continuar, diz e dá o botão. No código da 60 o teste trava em "Carregando…" |
| Botão no Outlook | 14 modelos, 9 com botão. Cor e espaço agora vêm da célula. Em Chrome, claro e escuro, 390 e 800 px: nenhum ponto da imagem mudou. **Num Outlook de verdade: não visto** |
| Google, caminho inteiro com a biblioteca real e resposta inventada | convidado entra; sem convite não cria conta; e-mail não conferido não entra; professor ainda precisa do segundo fator; conta suspensa fica fechada |
| Volta sem IA, ramo `preparo/volta-sem-ia`, commit `9b71ee9` | todos verdes; pacote `4329ddb` |

### Etapa 1, base de instituições, ramo `preparo/etapa-1`

| Conferência | Resultado |
|---|---|
| Duas instituições inventadas, 7 pessoas de fora, 96 tentativas cada | 672 tentativas: nada lido, nada mudado, nenhum e-mail |
| O mesmo no motor do D1, migrado pelo `wrangler` | 60 de 60 |
| As mesmas rotas para quem é de dentro | funcionam; sem isso o teste não provaria nada |
| Banco cheio recebe a 0009 | nenhuma linha muda, ninguém é vinculado, referências íntegras |
| Encerrar vínculo quando o registro falha no meio | nada muda |
| Código da volta (`74bf611`) no banco novo, com instituições | 45 de 45 |
| Código da 60 no banco novo, com instituições | 44 de 45: **não serve de volta** depois da primeira instituição |
| Regras quebradas de propósito | 153 de 153, 30 delas novas |
| Telas e os dez cenários do dono | os testes automáticos deles passam sem mudança |

Rota nova sem lugar no teste de instituições faz o teste falhar.

**Tempo no GitHub:** o trabalho "test" levava 18,5 minutos de 20. As regras quebradas de propósito foram para um trabalho próprio, ao mesmo tempo. Agora: 8 a 12 minutos de 20, e 11 a 15 de 30. Nenhum teste saiu.

**Um teste falhou uma vez no Safari** ("remarks saved late"): máquina lenta, clique em Publicar com o pedido anterior ainda a caminho. Refeito aqui com atraso de propósito: a página diz "não foi publicado, tente de novo" e nada se perde. O certo. O teste agora espera o pedido terminar.
