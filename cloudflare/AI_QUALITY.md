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

## Teste repetível (29/12/2026)

`bench/` tem os textos, a pontuação e o programa. `node bench/run.mjs --check` prova a pontuação sem rede e roda no GitHub. Com chave própria: ver as primeiras linhas de `bench/run.mjs`. Serve para o Workers AI e para qualquer fornecedor com o formato da OpenAI (Mistral, Groq, OpenRouter, Google).

12 textos inventados, 25 erros plantados, 2 rodadas, plano grátis da Cloudflare, 20 pedidos ao mesmo tempo:

| Modelo | Achou | Corrigiu o que estava certo | Citou o que não existe | Rodadas iguais | Tempo do meio | Neurônios nos 24 textos |
|---|---|---|---|---|---|---|
| **Gemma 4 26B** | 48 de 50 | 0 | 0 | 10 de 12 | 13,8 s | 133 |
| GPT-OSS 20B | 44 de 50 | 9 | 0 | 9 de 11 | 11,1 s | 404 |
| Llama 4 Scout | 44 de 50 | 20 | 2 | 10 de 12 | 34,7 s | 486 |
| Mistral Small 3.1 | 24 de 44 | 41 | 2 | 3 de 8 | 9,5 s | 1395 |

"Corrigiu o que estava certo" conta sugestões fora dos erros plantados; algumas podem ser melhorias de estilo. Os tempos são altos porque tudo rodou junto; com um pedido por vez o Gemma leva de 3 a 7 s. O GPT-OSS e o Mistral também devolveram respostas inválidas (1 e 5).

**Custo:** o plano grátis dá 10.000 neurônios por dia. Com a resposta curta deste teste, o Gemma gasta 5,5 por texto. Com o retorno completo do produto, de 24 a 60 na prática e de 6 a 12 na escola.

**Não rodaram:** Inkling 2 Small e DeepSeek V4.1 Flash exigem o plano pago; o Apertus 1.5 não está liberado para esta conta; o EuroLLM 9B responde que está sem configuração. **Letra de mão não foi repetida hoje:** o serviço recusa imagem por endereço, e a conexão usada não aceita as fotos por dentro. Vale a tabela de 27/12; `bench/run.mjs` com chave já envia as fotos do jeito certo.

## Fornecedores e menores de idade

| Fornecedor | Menores | Versão grátis usa os textos para treinar? |
|---|---|---|
| Google, Gemini API | proibido em aplicativo dirigido a menores de 18 ou que eles provavelmente usem | sim, fora da Europa; na Europa valem as regras do plano pago |
| OpenRouter | quem usa o serviço precisa ter 18 anos, desde a mudança de 2026 | depende de cada modelo |
| Mistral | os termos de consumidor pedem consentimento do responsável; os da API não foram lidos | sim, até desligar, segundo fonte secundária |
| Groq | termos sobre idade não encontrados | declara usar só para prestar o serviço |
| Cloudflare Workers AI | nada escrito, nem proibição nem permissão; carta pronta | declara que não |

Fontes: [Google](https://ai.google.dev/gemini-api/terms), [OpenRouter](https://openrouter.ai/terms), [Mistral](https://legal.mistral.ai/terms/row-consumer-terms), [Groq](https://console.groq.com/docs/legal/archive), [comparação de 18/10/2026](https://www.developersdigest.tech/blog/which-ai-apis-train-on-your-data). Lidos por busca, não por inteiro. **Nenhum serve hoje para texto real de menor sem parecer jurídico.**

## Sem IA

Tudo funciona sem ela: acervo, prática com autoavaliação, simulado, digitação da folha, correção do professor e publicação. O teste de contrato roda com a IA fora do ar e cobre a correção manual até o aluno ler. Com a IA ligada, o professor precisa abrir, conferir e publicar; nada chega ao aluno sozinho.
