# Etapa 3: base do redesign

Consolidado em 27/12/2026. **Seções 3 a 5 aprovadas pelo dono em 27/12, com as mudanças já escritas aqui.** Desde 27/12 a ferramenta oficial é o **Penpot**. Lotes 1, 2 e 3 desenhados, em cinza, para avaliação. Nada foi programado.

Fontes: auditoria do aluno (rodada 3), crítica de design (rodada 4) e auditoria do professor, de 24/12; DESIGN_SYSTEM_AUDIT.md; PARITY_MATRIX.md; API_CONTRACT.md; leitura do código. O blueprint com 20 pranchas, visto em 24/12, **não está nesta conversa**: dele só uso o que ficou registrado.

## 1. Decisões do dono

| Tema | Decisão |
|---|---|
| Quem vem primeiro | aluno e professor, juntos |
| Idioma | interface em português, pronta para outros; alemão no conteúdo de estudo |
| Nome | Sprachio, provisório |
| Ferramenta | **Penpot**, desde 27/12. O arquivo do Figma fica guardado, sem mudar |
| Direção visual | Verde Europeu, definida na Etapa 4. Não bloqueia os wireframes |
| Ícones | Phosphor Icons, provisório |
| Pesquisa | preparar, sem inventar resposta. Ver PESQUISA.md |
| IA | o essencial funciona sem ela; fornecedor em aberto |

## 2. O que as auditorias acharam

Situação na homologação: **aberto**, **corrigido** ou **conferir**, quando não testei agora.

| Tema | Achados (código da auditoria) | Situação | Pede do desenho |
|---|---|---|---|
| Início confuso | cerca de 2,5 telas, destinos repetidos (C01); atividade escondida (A01, A10); quatro zeros para quem começa | aberto | tarefa de hoje primeiro |
| Navegação | barra só no hub; "Início" e "Hub" para o mesmo lugar (N07); simulado e prática no mesmo destino (A03); área do professor à vista do aluno (A11) | aberto | um nome e um destino por função, menu por papel |
| Atividade | enunciado inteiro na lista, sem status, botão fora da tela (C02) | aberto | resumo, prazo, status, ação |
| Idiomas misturados | "Korrigieren", "Passwort", "Alle Turman" (A08, T19) | aberto | português; ver seção 7 |
| Nomes de nível | "A2" numa tela, "IVA 2" noutra | aberto | "IVA 2 (A2)" sempre |
| Correção livre | botão desligado sem dizer o que falta; nível não segue a turma (C06) | aberto | explicar ao lado do botão |
| Resultado | "Etapa 2, 4, 5" do método interno; sem próximo passo | aberto | o que foi bem, o que mudar, próximo passo |
| Tela da turma sem estilo | código, alunos e métricas grudados (PR01) | aberto | redesenhar a tela |
| Revisão docente | rubrica densa, rótulos colados | aberto | texto ao lado da rubrica |
| Texto perdido em falha | ao enviar atividade ou criar turma (T03, T04) | corrigido | manter o texto e avisar |
| Rascunho apagado antes da confirmação (F01) | aluno | corrigido, com teste | estado "não sei se chegou" |
| Excluir atividade não excluía (T09) | professor | corrigido | confirmar e mostrar erro |
| Criar atividade cai na turma mais nova (T02) | professor | conferir | escolher a turma antes |
| Teclado | simulados, foto, cartões de turma (N02, N03, T16) | conferir | tudo com foco e Enter |
| Tema escuro e sobreposição | texto claro no claro (N01); botão de tema sobre "Progresso" (N05) | conferir | nada flutuando sobre a barra |
| Alvos pequenos | cerca de 28 px (PR02) | conferir | 44 px no toque |
| Senha do aluno | caixa com senha à vista (T14) | conferir | menu separado, fluxo próprio |
| Vazios | mensagem repetida, sem ação (C07, C08) | aberto | uma frase, uma ação |
| Aparência | 55 tamanhos de letra, 42 cores soltas, 4 botões, 4 cartões | aberto | escala, tokens, componentes |

**Funciona e fica:** passos na ordem certa em Praticar, extremos de dificuldade explicados, aviso de que não é avaliação oficial, visão geral do professor, foco visível.

## 3. Arquitetura de informação

**Aluno**

| Lugar | Conteúdo | Hoje |
|---|---|---|
| **Início** | próxima tarefa e prazo, retorno novo, continuar rascunho, uma sugestão | hub |
| **Atividades** | para fazer, entregues, com retorno; dentro, enunciado, entrega e retorno | minhas-turmas, aufgabe-turma |
| **Praticar** | escrita, simulados, correção livre (digitada ou por foto), vocabulário | trainer, freie-korrektur, vokabeln |
| **Progresso** | histórico, evolução, erros recorrentes, indicadores de vocabulário | historico |
| Cabeçalho | notificações; conta: turmas, privacidade e IA, aparência, meus dados, sair | espalhado |

**Professor**

| Lugar | Conteúdo | Hoje |
|---|---|---|
| **Início** | quantas entregas esperam, prazos, atalhos | visão geral |
| **Correções** | fila única de todas as turmas, filtros por turma e situação; dentro, a revisão | dentro da turma |
| **Turmas** | alunos, atividades e prazos, código e convites, correção por IA da turma | minhas turmas |
| **Análise** | por turma, por atividade, por tipo de erro | análise |
| Cabeçalho | notificações; conta: segundo passo, aparência, sair | |

**Administrador:** contas, convites, turmas, pedidos de privacidade, relatórios. Só computador, sem redesenho nesta rodada além dos componentes comuns.

**Visitante:** início, entrar, convite, recuperar senha, privacidade, termos.

Regras: celular com barra inferior de 4 itens, tablet com trilho lateral, computador com menu lateral; mesma ordem sempre. Ao escrever ou corrigir, o menu some e fica "Sair e guardar". Endereços atuais continuam abrindo. Uma pessoa com dois papéis troca pela Conta.

## 4. Jornadas

Aluno e professor são **a mesma história**, então o primeiro protótipo cobre J1 e J2 juntas.

| | Jornada | Passos | Sem IA |
|---|---|---|---|
| J1 | Aluno faz a tarefa | Início → atividade → escrever → conferir → entregar → "entregue" → aviso de retorno → ler → rever um erro | igual |
| J2 | Professor corrige | Início → fila → texto e rubrica → (pedir rascunho à IA) → comentar → aprovar → publicar → próxima | comenta e pontua à mão |
| J3 | Professor cria atividade | escolher turma → escrever → nível, prazo → conferir → publicar | sem o gerador |
| J4 | Aluno pratica só | tipo → nível → enunciado → escrever → retorno → próximo passo | enunciado de um acervo; texto guardado, lista de autoavaliação |
| J5 | Folha à mão | foto → conferir o texto lido → seguir J1 ou J4 | digitar olhando a foto |
| J6 | Primeira vez | convite → conta → idade e autorização → privacidade → turma → J1 | igual; IA começa desligada |
| J7 | Vocabulário e erros | Praticar → cartões → criar à mão → rever → Progresso | igual |
| J8 | Simulado de proficiência | escolher prova → preparação → instruções → começar o tempo → escrever → avisos de 10 e 5 min → entregar, ou o tempo acaba → resultado | texto guardado, tempo usado e autoavaliação |

**J8, regras.** Preparação diz o que levar, quanto dura e que não há ajuda. Dá para treinar sem relógio ou com tempo extra. O relógio pode ser escondido. Sem internet, relógio e texto continuam no aparelho. Quando o tempo acaba, o texto é guardado e entregue como está. O resultado nunca é apresentado como oficial.

Novas, **aprovadas**, e precisam de servidor depois: prazos, notificações, acervo de enunciados, autoavaliação, cartão de vocabulário à mão.

## 5. Fluxos com estado

**Entrega (J1):** rascunho → enviando → entregue → em revisão → retorno publicado.

| Se | Mostrar |
|---|---|
| sem rede ao escrever | "Guardado neste aparelho" |
| envio sem resposta | "Não sabemos se chegou". Verificar antes de reenviar, nunca duplicar |
| envio recusado | motivo, texto intacto, tentar de novo |
| sessão vencida | entrar de novo e voltar ao texto |
| já entregue | mostrar a entrega, sem segundo envio |

**Correção (J2):** entregue → rascunho do professor → aprovada → publicada. O rascunho da IA é um ponto de partida, privado, e nunca publica sozinho.

**IA, em toda tela que a usa.** Cinco estados, sem citar fornecedor:

| Estado | Mensagem base | Saída |
|---|---|---|
| desligada por escolha | "A correção automática está desligada." | ligar em Conta, seguir sem |
| em pausa | "A correção automática está em pausa. Seu texto está guardado." | seguir sem |
| trabalhando, até 40 s | o que está sendo feito; pode sair da tela | cancelar |
| cota do dia acabou | quando volta | seguir sem |
| falhou ou veio incompleta | "Não deu certo desta vez." | tentar de novo, seguir sem |

O botão principal da tela nunca depende da IA.

## 6. Requisitos

**E** = essencial, funciona sem IA. **C** = complementar.

| | Requisito | Tipo | Existe |
|---|---|---|---|
| R1 | Ver tarefas da turma com status | E | sim, sem status claro |
| R2 | Escrever com rascunho automático e contagem de palavras | E | sim |
| R3 | Entregar uma vez, com confirmação | E | sim |
| R4 | Ler o retorno publicado pelo professor | E | sim |
| R5 | Ver histórico | E | sim |
| R6 | Rever vocabulário | E | sim; cartões só nascem da IA |
| R7 | Entrar em turma por código | E | sim |
| R8 | Escrever um simulado com tempo | E | sim; faltam modelos na homologação |
| R9 | Professor: turmas, alunos, atividades | E | sim |
| R10 | Professor: fila única de entregas | E | não, está por turma |
| R11 | Professor: corrigir à mão, aprovar, publicar | E | sim |
| R12 | Professor: análise | E | parcial |
| R13 | Conta: segundo passo, privacidade, baixar e excluir dados | E | sim |
| R14 | Retorno automático na prática | C | sim |
| R15 | Rascunho de correção por IA para o professor | C | sim |
| R16 | Ler folha por foto | C | sim |
| R17 | Gerar enunciado | C | sim |

**Regras fixas:** IA é apoio de estudo, nunca nota oficial. Na escola, o aluno só vê depois da aprovação. IA começa desligada, com permissão separada para prática e escola. Foto: a pessoa confere o texto lido. WCAG 2.2 AA, 320 px, teclado, tema claro e escuro.

## 7. Idioma

- Todo texto da interface vem de um catálogo por chave (`entrega.enviada`), com `pt-BR` como padrão. Nenhum texto solto na tela.
- Frase inteira por chave, com lugar para números e nomes. Nunca juntar pedaços. Plural pela regra do idioma (`Intl.PluralRules`), data e número por `Intl`.
- Idioma da interface e idioma de estudo são dois campos separados. Conteúdo alemão leva `lang="de"`.
- No Penpot: caixas que crescem, folga de 35%, teste de cada tela com texto longo.
- Mensagens do servidor vão como código; a tela traduz.
- Agora só português. Alemão e inglês da interface ficam para depois.

## 8. Direção visual

Verde Europeu entra depois dos wireframes, que saem em cinza. Regra já certa: **verde da marca não pode ser o mesmo verde de "correto"**, e nenhuma cor sozinha carrega sentido. Contraste mínimo 4,5:1 nos dois temas.

## 9. Wireframes

Celular 390, tablet 768 e computador 1366; 320 conferido em cada lote. **Lote 1, J1 e J2: feito** e migrado do Figma. **Lote 2, J3, J4, J8: feito**, com acervo, estados de carregar, erro, vazio e sem internet, e notas de acessibilidade. **Lote 3: feito**, com J5 (foto), J6 (convite, conta, idade, privacidade, pedido de entrada), J7, Progresso, Análise, Conta por papel, administrador (só computador) e estados excepcionais.

Regras que o lote 3 fixou, à espera de aprovação:

- Digitar é o caminho principal da folha à mão. Ler por programa pede permissão na hora e diz que a foto vai para um serviço externo.
- O código da turma só pede. O professor vê nome e e-mail, aceita ou recusa, e pode desfazer.
- O professor não vê quem já começou um rascunho.
- Toda porcentagem da análise diz sobre quantos textos. Conta só textos corrigidos.
- Aluno, professor e administrador têm telas de conta separadas. Administrador não nasce pelo site.
- Ação sem volta pede confirmação; a do administrador pede também o código do autenticador.
- Cor: os componentes usam papéis. Faltam cinco papéis novos: sucesso, erro, atenção, ia e foco.

Em aberto: regra para menores; código no e-mail antes do primeiro autenticador, que o servidor ainda não faz.

## 10. Ordem e paradas

1. Dono aprova as seções 3 a 5. Feito em 27/12.
2. Lotes 1 a 3 no Penpot, em cinza, clicáveis. Feito.
3. Validar o arquivo no Penpot real.
4. Pesquisa com pessoas, com os lotes na mão. Ajustes.
5. Sistema visual Verde Europeu. Dono aprova.
6. Código, tela por tela, só na homologação. Ordem do dono em 29/12; ver seção 11.

Os testes de navegador usam textos e identificadores das telas atuais: mudam junto com cada tela, sem perder o que verificam.

## 11. Implementação, 29/12/2026

Direção: **Estufa com a margem de correção do Caderno**. O que se escreve é igual aos wireframes; o que se vê é igual às 14 telas de alta fidelidade do Penpot. As outras telas usam os mesmos componentes.

**Comparação com o Penpot.** O Penpot não estava conectado na hora; as medidas vêm do arquivo `.penpot`, cujos textos e cores já tinham sido conferidos no Penpot aberto. Das 14 telas claras, 13 têm par no site; a pergunta de excluir cartão não foi medida: para cada texto que existe nos dois lados, tamanho, peso, letra, cor, entrelinha e posição. Cores: 97 de 97 iguais, no claro e no escuro. A primeira medida achou diferenças que a vista não pegou, e foram corrigidas: letra e altura dos botões, altura do cabeçalho, tela de entrada, fundo do enunciado, números da margem, cartão de estudo, conta em duas colunas.

**Diferenças que ficaram, de propósito:**

| Onde | Penpot | Site | Porquê |
|---|---|---|---|
| Título da página no tablet e no computador | 16 px para dentro da borda | alinhado com o conteúdo | alinhamento |
| Conta no computador | sem menu ao lado | com menu | não perder a navegação |
| Turma no computador | pedidos, alunos e erros | os três, e as atividades entre pedidos e alunos | os wireframes têm as atividades aqui |
| Rever cartão | dois botões | três | wireframes |
| Administração em tela pequena | só um aviso | aviso e "Continuar nesta tela" | quem amplia a página a 400% cairia no aviso (WCAG 1.4.10) |
| Menu ao corrigir no computador | com menu | com menu; o texto da seção 3 pedia sem | vale o desenho aprovado. No celular, no tablet e ao escrever, some |
| Tablet | barra embaixo | barra embaixo; a seção 3 pedia trilho ao lado | vale o desenho aprovado |
| Nomes | professora, aluna | professor, aluno, ou frase sem gênero | não sabemos o gênero de ninguém |

**Corrigido em 30/12/2026:** pedidos com Aceitar e Recusar, tabela de alunos e "O que a turma mais erra" na página da turma; sem menu embaixo ao escrever no celular e no tablet; posição do título e dos ícones no celular; entrelinha do menu, da legenda e dos números da margem; recuo do texto; lixeira no botão Excluir; "Esqueci a senha" à esquerda. Depois, no mesmo dia: ao escrever não há menu em nenhum tamanho; na rubrica, "Comentar" na linha do critério; "Devolver o texto" como ligação; níveis por extenso no acervo; sem anel de foco no título; letras em woff2, 19% menores.

**O que não foi feito:** pedido de correção de nome (M20): a pessoa muda o próprio nome na hora.

**Precisa de gente:** professor de alemão rever os 30 enunciados, os 6 simulados e as listas de conferência; o dono olhar o ícone novo.
