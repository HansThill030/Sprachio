# Qualidade da IA

27/12/2026. Textos e nomes inventados. **A IA dá retorno de estudo, nunca nota oficial.** Na escola, o professor aprova antes de o aluno ver.

## Gramática

12 textos (A2, B1, B2, C1), 25 erros plantados, 4 textos sem erro, formato da correção escolar.

| Modelo | Achou | Corrigiu o que estava certo | Neurônios por texto |
|---|---|---|---|
| **Gemma 4 26B**, 3 rodadas | 69 de 75 (92%) | 6 vezes "corrigiu" para o mesmo texto; agora filtrado | 11 |
| Qwen 3.8 27B | 23 de 25 | 2 sugestões a mais; melhores explicações | 139 |
| GPT-OSS 120B | 23 de 25 | muitas | 63 |
| Mistral Small 3.1 | 22 de 25 | muitas | 30 |
| GPT-OSS 20B | 20 de 25 | muitas, explicações erradas | 20 |
| GLM 4.7 Flash | 10 de 25 | explicações erradas | 13 |

Gemma continua: qualidade igual à melhor por um doze avos do consumo do Qwen. Nas três rodadas, nível e situação saíram praticamente iguais. Sempre deixou passar "hören nicht den Lehrer" e "höhere Preise … führen würde". Inkling, DeepSeek, Apertus e EuroLLM não responderam nesta conta.

## Letra de mão

Cinco páginas pautadas com letras diferentes, tortas, com sombra e ruído (`test/handwriting/`). São **fontes que imitam escrita**, não gente escrevendo.

| Letra | Gemma, palavras erradas em 5 rodadas | Qwen, 1 rodada |
|---|---|---|
| Caveat | 0 de 44 | 0 |
| Kalam | 0 de 43 | 0 |
| Reenie Beanie | 0 de 36 | 0 |
| Dancing Script | 0 a 1 de 42 | 2 |
| Nothing You Could Do | 3 de 39, sempre | 1 |

3 a 7 segundos e 7 a 12 neurônios por página no Gemma; 93 a 155 no Qwen. O Mistral errou o formato e se repetiu.

**Defeito achado e corrigido:** na última letra, "k" parece "K". O modelo leu "Kann, Kommen, Krank" e culpou o aluno por três erros que não existiam. Agora, em foto, diferença só de maiúscula em letra ambígua não conta como erro, o modelo recebe a instrução de dar o benefício da dúvida, e a tela pede para comparar o texto lido com a folha. O preço: um substantivo escrito com minúscula pode passar em foto.

## Tempo e consumo por operação

| | Tempo | Neurônios |
|---|---|---|
| Criar atividade | 1 a 7 s | 9 a 24 |
| Corrigir prática | 10 a 39 s | 24 a 60 |
| Corrigir foto, retorno completo | 25 s | 51 |
| Corrigir na escola | 3 a 7 s; 15 s com 14 juntas | 6 a 12 |

## Limites

- A pontuação por rubrica varia: textos quase iguais já receberam 12 e 20 de 24. Serve para conversar, não para dar nota.
- Falta comparar com professores de alemão e com folhas reais de alunos, com autorização.
