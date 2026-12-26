# Privacidade e menores de idade

Levantado em 26/12/2026. A parte 1 foi conferida no código, no banco ou no painel. A parte 3 é para advogado: nada aqui é parecer jurídico.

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
| O navegador carrega fontes do Google, que recebe o IP | código |
| Sem Google Analytics, sem Gemini, sem Supabase nesta versão | o build falha se restar referência ao Supabase ou ao Analytics |

## 2. Condições dos fornecedores de IA

| | Gemini API | Google Cloud (Vertex) | Workers AI |
|---|---|---|---|
| Aplicativo para menores | **proibido**: não pode ser dirigido a menores de 18 anos nem ter acesso provável por eles | **mesma proibição** | nenhuma regra de idade encontrada nas páginas consultadas |
| Usuários na UE, Suíça, Reino Unido | só com serviço pago | não verificado | não verificado |
| Uso do conteúdo | na versão grátis, o Google usa e pessoas podem ler | não verificado | declara não reter e não treinar |
| Fonte | [termos](https://ai.google.dev/gemini-api/terms) | [termos](https://cloud.google.com/terms/service-terms) | [uso de dados](https://developers.cloudflare.com/workers-ai/platform/data-usage/) |

Limites desta pesquisa:

- Não achar uma regra de idade no Workers AI **não é autorização**. Peça confirmação escrita à Cloudflare.
- A Cloudflare trata os modelos como serviço de terceiros, cada um com sua licença. O Gemma 4 saiu sob Apache 2.0, segundo o [Google](https://opensource.googleblog.com/2026/03/gemma-4-expanding-the-gemmaverse-with-apache-20.html), sem a lista de usos proibidos dos Gemma anteriores.
- Uma resposta do modelo trouxe o nome `gemma-4-26b-a4b-it-external`. Perguntar o que "external" significa e onde o texto é processado.
- O Gemini do Google Workspace for Education, para alunos, é outro produto e outro contrato. Não libera a API.

**Alerta sobre o site atual (Supabase).** A página `datenschutz.html` diz que o Sprachio também se dirige a alunos com menos de 16 anos e que envia textos e fotos ao Gemini. As duas coisas juntas contrariam os termos acima. Nada foi mudado lá, porque a produção está fora do escopo.

## 3. Para revisão jurídica

1. **Consentimento de menores.** O sistema registra a escolha do aluno. Não verifica idade nem coleta autorização dos pais ou da escola. Definir quem autoriza, no Brasil (LGPD, art. 14) e na UE (RGPD, art. 8).
2. **ECA Digital, Lei 15.211/2025**, em vigor desde 17/03/2026, para serviços dirigidos a crianças e adolescentes ou com acesso provável por eles. Ver aplicação ao Sprachio, conferência de idade e supervisão dos pais. Regulamento: Decreto 12.880/2026.
3. **AI Act da UE.** Avaliar resultados de aprendizagem está na lista de alto risco (Anexo III). As obrigações passaram para 02/12/2027. O professor decide a nota escolar aqui; confirmar se isso muda o enquadramento.
4. **Papéis e contratos.** Quem é controlador, escola ou Sprachio. Contrato de tratamento de dados com a Cloudflare.
5. **Transferência internacional.** O banco está nos EUA. Um D1 só aceita a jurisdição `eu` na criação, então a escolha vem **antes** de qualquer dado real. Não há opção de Brasil.
6. **Prazos de guarda.** Nada é apagado por idade. O relatório do administrador conta o que passou de 90 dias e de 1 ano.
7. **Identificação do responsável**, contato e encarregado de dados no texto público.
8. **Direitos sobre os modelos DSD** antes de importar.

A página pública `/datenschutz` desta versão descreve só o que está na parte 1 e avisa que falta a revisão.
