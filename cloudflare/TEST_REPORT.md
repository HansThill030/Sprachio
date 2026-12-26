# Relatório de testes

Atualizado em 26/12/2026. Números lidos do GitHub Actions, workflow `cloudflare`.

| Suíte | Onde | Resultado |
|---|---|---|
| Testes antigos, 10 arquivos | CI | passam |
| Contrato da API | CI, SQLite real, Better Auth real | 145/145 |
| Mutação | CI | 28/28 quebras detectadas |
| Navegador | CI, Chromium, CSP publicada | 41/41 |
| Modelo de IA real | 4 chamadas diretas, textos e foto inventados | ver abaixo |
| Contrato no D1 real e no workerd | versão anterior, 26/12 à tarde | 109/109 |
| **Contrato e navegador na versão nova publicada** | | **não feito: a versão nova não foi publicada** |

## O que a mutação e o navegador acharam

- Dois testes que faltavam: publicar sem aprovação e consentimento do aluno. O código já barrava; agora há teste.
- Excluir conta falhava com dados em `historico`, `vocabulario`, `rascunhos` ou `turma_membros`. Corrigido.
- Tema escuro: opção escolhida no Trainer quase invisível; aba ativa e botão com contraste baixo. Corrigido.
- Campos sem rótulo e histórico mais largo que a tela em 360 px. Corrigido.

## IA real

Gemma 4 26B: seis de seis erros plantados com explicação certa, 18 neurônios, 6 s. Foto digitada em fonte inclinada: transcrição exata e erro achado, 5 neurônios, 5 s. Letra de mão real não foi testada. Mistral Small 3.1 deu explicações gramaticais erradas e foi descartado.

## Limites

- O teste de navegador usa resposta de IA simulada e substitui o CDN do gráfico.
- A concorrência no CI é intercalada, não paralela. A paralela real foi vista no D1 com a versão anterior.
- Sem teste em Safari ou Firefox, sem leitor de tela, sem medida a partir do Brasil.
