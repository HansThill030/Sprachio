# Etapa 3: redesign de UX/UI

Preparação, 27/12/2026. **Nenhuma tela nova foi desenhada ou programada.** Este texto define o que fazer, em que ordem e o que não pode quebrar.

## O que entra e o que não entra

Entra: arquitetura de informação, jornadas, navegação, textos da interface, wireframes, depois sistema visual.

Não entra até ordem do dono: código visual, escolha da IA, migração, produção.

## Quem usa

| Pessoa | Quer | Onde |
|---|---|---|
| Aluno com turma | fazer a tarefa e ver o que o professor disse | celular, com pressa |
| Aluno sozinho | treinar para o DSD e saber se melhora | celular ou computador |
| Professor | mandar tarefa, ler entregas, corrigir rápido | computador |
| Administrador | contas, turmas, pedidos de privacidade | computador, raro |

São hipóteses a partir do produto. **Falta falar com gente de verdade:** 5 alunos e 3 professores bastam para começar.

## O que existe hoje

14 telas de uso: início público, login, segundo passo, recuperar senha, hub, praticar (4 passos), correção livre, histórico, vocabulário, minhas turmas, abrir atividade, professor, revisão docente (dentro de professor), administração. Mais privacidade e termos.

## Problemas vistos no código e nas telas

| | Problema | Onde | Peso |
|---|---|---|---|
| 1 | O hub oferece cerca de 12 caminhos, com repetição: "Atividades da turma", "Minhas atividades" e "Minhas turmas"; "Meu progresso" e "Meu histórico" | hub | alto |
| 2 | A tarefa da turma, o motivo mais provável da visita, disputa espaço com o resto | hub | alto |
| 3 | A barra inferior existe só no hub; nas outras telas só há "← Início" ou "← Hub" | todas | alto |
| 4 | Alemão e português misturados na interface: "Korrigieren", "Bewertung", "Text wird analysiert" | correção livre, resultado | alto |
| 5 | O resultado mostra "Etapa 2, 4 e 5" do método interno, sem 1 nem 3, e nenhum próximo passo claro | resultado | alto |
| 6 | A rubrica do professor é a tela mais densa | revisão docente | alto |
| 7 | "Praticar", "Simulado" e "Correção livre" são três portas para "escrever e receber retorno" | hub, praticar | médio |
| 8 | Espera de até 39 s pela correção, sem progresso real | resultado | médio |
| 9 | 55 tamanhos de letra e estilos soltos | tudo | médio, fase visual |

## Hipótese de estrutura, para testar

| Aluno, 4 lugares | Professor, 3 lugares |
|---|---|
| **Hoje**: tarefa da turma, continuar texto, 1 sugestão | **Para corrigir**: fila de entregas de todas as turmas |
| **Escrever**: exercício, simulado ou meu texto, por foto ou digitado | **Turmas**: alunos, atividades, código |
| **Progresso**: histórico, erros frequentes, vocabulário | **Resultados**: por turma e por erro |
| **Conta**: turmas, privacidade, tema, sair | Conta |

## Jornadas a desenhar, nesta ordem

1. Aluno recebe tarefa, escreve, entrega, lê o retorno publicado.
2. Professor vê a fila, abre, corrige com ou sem IA, aprova, publica.
3. Aluno sozinho escreve, recebe retorno, revê um erro.
4. Aluno fotografa a folha, confere o texto lido, recebe retorno.
5. Primeira visita: convite ou código, conta, consentimento, primeira tarefa.
6. Professor cria turma e primeira atividade.
7. O que dá errado: sem rede, IA em pausa ou sem cota, link vencido, segundo passo perdido.

Cada jornada precisa funcionar **com a IA desligada**. Assim a escolha da IA não trava o desenho.

## O que o desenho tem de respeitar

- IA é retorno de estudo, nunca nota oficial, e o aviso fica visível.
- Na escola, o aluno só vê a IA depois de o professor aprovar.
- IA começa desligada e pede permissão, separada para prática e escola.
- Em foto, a pessoa confere o texto lido.
- Rascunho nunca se perde.
- WCAG 2.2 AA, 320 px, teclado, tema claro e escuro.
- Português na interface; alemão só no conteúdo de estudo.
- Endereços atuais continuam abrindo.

Os testes de navegador se apoiam em textos e identificadores das telas. O redesign vai quebrar parte deles: atualizar junto com cada tela, sem apagar o que verificam.

## Entregas e pontos de parada

| Passo | Entrega | Dono decide |
|---|---|---|
| 1. Entender | roteiro de conversa, mapa das telas atuais, achados | o que vale resolver |
| 2. Estruturar | mapa do site, navegação, nomes | a estrutura |
| 3. Jornadas | 7 fluxos, com erros e telas vazias | a ordem |
| 4. Wireframes em cinza | celular primeiro, depois computador | cada jornada |
| 5. Teste com 5 pessoas | o que travou, ajustes | seguir ou refazer |
| 6. Sistema visual | letra, cor, espaço, componentes | a direção |
| 7. Código | tela por tela, na homologação | começar |

## Decisões para começar

1. Quem vem primeiro: aluno com turma, aluno sozinho ou professor? Sugestão: aluno com turma, junto com a fila do professor.
2. Interface só em português, ou também em alemão?
3. Dá para conversar com 5 alunos e 3 professores? Com menores, só com autorização dos responsáveis.
4. A marca fica (nome, símbolo, roxo e índigo), ou também muda?
5. Onde desenhar os wireframes: quadro editável aqui ou Figma?
