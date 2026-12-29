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
| Safari, neste commit | GitHub, macOS | **não rodou**: a máquina ficou na fila e foi cancelada. Último Safari aprovado: 28/12, commit `486e9e3` |

Revisão independente do código novo: 13 falhas achadas e corrigidas antes de publicar. As principais: cópia antiga trazia de volta conta excluída; retenção de 31 dias em vez de 30; cadastro falso podia gastar a cota de senhas; convite dizia "enviado" sem ter saído.

**Falta:** Resend de verdade, em Gmail e Outlook.
