# Privacidade e menores de idade

Levantado em 26 e 27/12/2026. A parte 1 foi conferida no código, no banco ou no painel. A parte 3 é para advogado: nada aqui é parecer jurídico.

## 1. Verificado

| Fato | Como foi conferido |
|---|---|
| Senha só em hash; chave do segundo fator cifrada | código, teste de contrato |
| Sessão não guarda IP nem navegador | teste de contrato no D1 real; antes guardava |
| Registros do Worker têm só método, caminho, status e tempo | configuração publicada; antes a Cloudflare guardava IP, cidade e CEP por pedido |
| Texto do aluno não vai para registros nem para a contabilidade de IA | código, teste de contrato |
| Foto não é gravada | código; R2 só contém a cópia de segurança do banco de teste |
| Professor vê só entregas das próprias turmas; admin não vê textos | teste de contrato no D1 real |
| IA desligada até a pessoa permitir; na escola exige aluno, professor e turma | teste de contrato |
| E-mail, link e telefone saem do texto antes da IA; **nomes e fotos não** | código |
| Exportar e excluir conta | teste de contrato e jornada publicada |
| O banco fica no leste da América do Norte (ENAM) | API da Cloudflare |
| Fontes e gráfico vêm do próprio site; o navegador só fala com o site e, no login, com o Turnstile da Cloudflare | código, CSP, teste de navegador que falha com qualquer outro endereço |
| Sem Google Analytics, sem Gemini, sem Supabase nesta versão | o build falha se restar referência ao Supabase ou ao Analytics |

## 2. Condições dos fornecedores de IA

| | Gemini API | Google Cloud (Vertex) | Workers AI |
|---|---|---|---|
| Aplicativo para menores | **proibido**: não pode ser dirigido a menores de 18 anos nem ter acesso provável por eles | **mesma proibição** | nenhuma proibição nem permissão nos termos |
| Decisão sobre pessoas em educação | não verificado | não verificado | permitida **com** avaliação de risco, supervisão humana e testes (política de IA, 4.1) |
| Uso do conteúdo | na versão grátis, o Google usa e pessoas podem ler | não verificado | declara não reter e não treinar |
| Fonte | [termos](https://ai.google.dev/gemini-api/terms) | [termos](https://cloud.google.com/terms/service-terms) | tabela abaixo |

Cloudflare, lido em 27/12/2026:

| Documento | O que diz para o Sprachio |
|---|---|
| [Termos da plataforma](https://www.cloudflare.com/service-specific-terms-developer-platform/), 14/12/2026 | Não falam de menores nem de educação. O cliente responde por entradas e saídas (5). Modelos são produtos de terceiros (4). Pedidos podem ir a outro provedor (7), e aí o DPA não vale (8.2) |
| [Política de uso de IA](https://www.cloudflare.com/service-specific-terms-other-terms/#cloudflare-ai-services-acceptable-use-policy), 14/12/2026 | Proíbe explorar vulnerabilidade por idade (3.1a) e inferir emoções na escola (3.1e). Decisão relevante em educação exige avaliação de risco, supervisão humana, testes (4.1); o responsável é o cliente (4.2). Avisar que é IA (5.1). Seguir a licença do modelo (6.5.1) |
| [Uso de dados](https://developers.cloudflare.com/workers-ai/privacy/) | Sem retenção e sem treino. Vale para o Workers AI, não para provedor externo |
| [Contrato](https://www.cloudflare.com/terms/) e [DPA 6.4](https://www.cloudflare.com/cloudflare-customer-dpa/), 03/04/2026 | O DPA já faz parte do contrato (6.1). Cobre leis da Europa e dos EUA. **Não cita a LGPD nem as cláusulas-padrão da ANPD.** Não cita alunos nem crianças |
| [Aviso de novos termos](https://www.cloudflare.com/terms/), a partir de 15/01/2027 | A idade mínima de **quem contrata** baixa de 18 para 16 anos, segundo o anúncio de 14/12/2026 (lido em cópias do texto, não no blog da Cloudflare). Não trata dos usuários finais |

Conclusão: não há proibição escrita, e isso **não é autorização**. A carta está em `CLOUDFLARE_LETTER.md`. O que a política pede já existe em parte: professor aprova antes de publicar, a tela avisa que é IA e que não é nota oficial, e há bateria de testes. Falta a avaliação de risco escrita.

- O Gemma 4 saiu sob Apache 2.0, segundo o [Google](https://opensource.googleblog.com/2026/03/gemma-4-expanding-the-gemmaverse-with-apache-20.html).
- Uma resposta trouxe o nome `gemma-4-26b-a4b-it-external`. A carta pergunta o que "external" quer dizer: se for provedor externo, o DPA pode não cobrir.

**Alerta sobre o site atual (Supabase).** A página `datenschutz.html` diz que o Sprachio também se dirige a alunos com menos de 16 anos e que envia textos e fotos ao Gemini. As duas coisas juntas contrariam os termos acima. Nada foi mudado lá, porque a produção está fora do escopo.

## 3. Leis: o que se aplica e o que falta

Leitura técnica, sem valor de parecer.

| Lei | Situação do Sprachio | Já existe | Falta |
|---|---|---|---|
| **LGPD**, art. 14 | Trata dados de crianças e adolescentes; vale o melhor interesse. Menor de 12 anos: consentimento de um responsável, quando a base for consentimento | coleta mínima, exportar, excluir, consentimento de IA separado | base legal escrita; quem autoriza (escola ou responsável); encarregado e contato; relatório de impacto |
| **LGPD**, transferência | União Europeia é destino adequado desde 26/01/2026 ([Res. CD/ANPD 32/2026](https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados)). EUA não: pedem as cláusulas-padrão da Res. 19/2024, sem alteração | nada | escolher a região (parte 4) e as cláusulas com a Cloudflare |
| **ECA Digital**, Lei 15.211/2025 | Em vigor desde 17/03/2026. O [guia da ANPD](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-fornecedores-de-produtos-ou-servicos-de-tecnologia-da-informacao.pdf/@@display-file/file) de 28/10/2026 não isenta escola nem empresa pequena; ajusta o rigor ao porte e cita plataformas educativas (p. 9-10). O Sprachio é dirigido a esse público, então está no alcance | privacidade por padrão (IA desligada), sem anúncio, sem perfil comercial, sem rede social | gestão de riscos e avaliação de impacto escritas (art. 8º); decidir a conferência de idade (art. 10); prazo de adaptação do guia de idade vai a 17/03/2027, segundo fonte secundária |
| **RGPD** | Vale se houver alunos na UE. Consentimento digital próprio só a partir de 13 a 16 anos, conforme o país; na Alemanha, 16 | exportar, excluir, minimização | confirmar se haverá alunos na UE; representante na UE (art. 27); avaliação de impacto (art. 35) |
| **AI Act** | Avaliar resultado de aprendizagem é alto risco (Anexo III). Obrigações adiadas para 02/12/2027 | professor decide; IA nunca dá nota oficial | confirmar enquadramento antes de operar na UE |

Do guia da ANPD foram lidas 57 páginas; o final ficou fora do trecho disponível.

## 4. Onde pôr o banco

Nada foi migrado. O D1 só aceita jurisdição **na criação**, então a escolha vem antes do primeiro dado real.

| | EUA (hoje, ENAM) | **Europa, jurisdição `eu`** | Outra |
|---|---|---|---|
| LGPD | exige cláusulas-padrão da ANPD, que o DPA não tem | destino adequado, sem cláusula | igual aos EUA |
| RGPD | possível pelo Data Privacy Framework e cláusulas da UE | caso mais simples | pior |
| Garantia de local | só dica (ENAM); existe `us` | garantida para o banco e réplicas | América do Sul não existe |
| Distância do Brasil | menor | maior; o Worker ao lado do banco reduz isso a uma ida e volta por pedido | maior |
| Custo | igual | igual | igual |

**Recomendação: criar o banco definitivo com jurisdição `eu`** e mudar `placement` para `aws:eu-central-1` junto. Limite honesto: isso prende o **banco**. O Worker e a IA ainda podem rodar fora da UE; a carta pergunta isso. A latência a partir do Brasil não foi medida.

## 5. Outros pontos para o advogado

1. Papéis: escola ou Sprachio como controlador, e contrato entre eles.
2. Prazos de guarda. Fora as versões de texto que ficaram de lado (30 dias), nada é apagado por idade; o relatório do administrador conta o que passou de 90 dias e de 1 ano.
3. Direitos sobre os modelos DSD antes de importar.

A página pública `/datenschutz` desta versão descreve só o que está na parte 1 e avisa que falta a revisão.
