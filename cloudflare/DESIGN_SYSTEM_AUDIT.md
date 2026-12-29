# Auditoria do design system

**Vale para as páginas antigas, que seguem na produção.** As telas novas da homologação não usam `css/styles.css`; ver ETAPA_3_REDESIGN.md, seção 11.

Medida sobre `css/styles.css`, as páginas HTML e `js/`. Nada foi redesenhado: a migração não mistura mudança visual.

## Resumo

A base é boa: 22 tokens, tema escuro completo, foco de teclado visível e respeito a movimento reduzido. O problema é o que contorna a base: estilos inline e tamanhos soltos.

| Categoria | Definido | Fora do padrão |
|---|---|---|
| Cores | 20 tokens | 42 hex soltos em `styles.css` (26 distintos), 21 em estilos de página |
| Tipografia | nenhum token | 55 tamanhos de fonte distintos |
| Espaçamento | nenhum token | valores livres |
| Raio | 2 tokens (8 e 10 px) | também 6, 12, 16, 20 px |

## Achados

| Problema | Onde | Sugestão |
|---|---|---|
| Estilo inline | `professor.html` 25, `trainer.html` 18, `freie-korrektur.html` 17, `js/app.js` 59 | mover para classes |
| Botões paralelos ao par `primary`/`ghost` | `big-cta`, `auth-btn`, `btn-sair`, `btn-aufgabe` | um botão, com variante e tamanho |
| Cartões repetidos | `hist-card`, `class-card`, `turma-card`, `tile` | um cartão base |
| Idiomas misturados na mesma tela | login ("Passwort" e "Entrar"), área do professor ("Alle Turman", "Entfernen") | português na interface, alemão só no conteúdo de estudo |
| Rótulos e campos colados na revisão docente | rubrica em `js/school-review.js` | um campo por linha, rótulo acima |
| `select` sem estilo próprio nem regra de foco | revisão, rubrica, papéis | incluir nas regras de campo |
| Fonte IBM Plex Mono citada e nunca carregada | 3 páginas | usar a família do sistema |

## Prioridade

1. Rubrica da revisão docente: é a tela mais difícil de ler e a mais importante para o professor.
2. Idioma único na interface.
3. Escala de tipografia com cerca de 7 tamanhos, depois remover os estilos inline.

Contraste do botão principal conferido no tema escuro: 15,45:1.
