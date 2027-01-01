# Decisões

1. **Better Auth para sessão, cookie, senha e Google.** Links de uso único, confirmação antes de criar a conta e TOTP por sessão seguem em `src/auth.mjs`, porque a biblioteca não oferece essas três regras do mesmo jeito.
2. **Páginas compartilhadas.** `build.mjs` gera a versão Cloudflare. Textos, rótulos, contraste e rubrica foram corrigidos nas páginas originais desta branch; valem para o Supabase só se o dono fizer merge. Cada ajuste falha o build se o trecho original mudar.
3. **Rotas com nome de tabela e lista fechada.** As páginas já montam filtros no formato PostgREST. Aceitamos só `select`, `order`, `limit`, `eq`, `in` e `is.null`, por tabela e coluna permitidas. Não existe SQL genérico.
4. **Segundo fator por aplicativo (TOTP), exigido no servidor.** O original manda código por e-mail e avisa que isso não é um segundo fator real. Professor e admin sem TOTP não leem dados de turma. Perda do aplicativo: operação manual (DEPLOYMENT.md).
5. **Conta só nasce após confirmar o e-mail.** Até lá existe apenas um registro temporário, então ninguém reserva o endereço de outra pessoa.
6. **Travas do PostgreSQL viraram `db.batch()`.** Cada comando depende de `changes()=1` do anterior. Conferido no D1 real.
7. **Excluir atividade só sem entregas.** O original apagaria as entregas em cascata.
8. **`erros_aprendizagem` é preenchida ao salvar o histórico.** O hub depende dela e nenhum código do repositório a grava; a regra (categoria = explicação da correção) é inferência nossa. `progresso_resumos` não é usada por nenhuma página e fica vazia.
9. **Workers AI, não Gemini.** Os termos do Gemini excluem aplicativos usados por menores. A Cloudflare declara não guardar nem treinar com o conteúdo, e há cota diária grátis. A simulação continua para testes.
10. **Sem Google Analytics neste ambiente.**
11. **Resend para e-mail**, escolhido pelo dono em 29/12/2026. Com o Workers pago, o envio da própria Cloudflare continua possível, sem chave guardada (COSTS.md).
12. **R2 sem uso.** Nenhuma função guarda arquivo; guardar fotos de menores sem necessidade seria pior.
13. **Cadastro pede a senha de novo no link.** Sem isso, alguém poderia cadastrar o e-mail de outra pessoa com senha própria e esperar o clique.
14. **Banco ocupado: esperar e repetir**, só para o erro "overloaded", em que o comando nunca rodou.
15. **Senhas do Supabase não são importadas**, embora fosse possível conferir bcrypt: custaria CPU acima do plano e manteria hashes antigos vivos.
16. **Worker ao lado do banco** (`aws:us-east-1`). Se o banco for para a Europa, mudar os dois juntos.
17. **O código da turma só pede entrada.** Quem deixa entrar é o professor da turma (decisão do dono, 27/12). O código circula em grupos de mensagem; sozinho, não prova nada.
18. **Marca oficial: C3, Editorial Floresta** (decisão do dono, 31/12/2026). O logo é desenho, nunca texto digitado. A partir de 144 px de largura; menor que isso, só a andorinha. Tema escuro usa o arquivo próprio, sem filtro. O verde da marca (`#125A47`, `#083C31`) não é a cor de sucesso; os tokens de função não mudaram. No e-mail o logo vai dentro da mensagem (`content_id`), em placa clara, sem endereço externo nem rastreio.
19. **O aparelho guarda uma versão inteira ou nenhuma.** O service worker confere o SHA-256 de cada arquivo antes de guardar: a troca leva segundos para chegar a toda a rede, e um arquivo velho ficaria guardado até a próxima versão. Por isso, nada pode reescrever as páginas no caminho (minificar, ofuscar e-mail): o site abriria, mas sem funcionar offline.
20. **O endereço do dono só existe no Worker, como segredo.** O `wrangler` mostra textos comuns ao comparar com o painel, e o registro do GitHub é público. Um teste recusa endereço de caixa pessoal neste repositório.
21. **Uma rede, um contador para links de e-mail.** O segredo do link não se adivinha; o limite contém o custo de tentar. 300 em 15 minutos, porque uma escola inteira costuma sair por um endereço só.
22. **Rascunho que não pode mais ser entregue continua da pessoa.** A página mostra o texto e deixa apagar. O site não apaga sozinho: prazo de guarda é decisão do dono com o advogado.
23. **Instituição e vínculo, não papel novo** (aprovado pelo dono, 01/01/2027). Estudar não pede vínculo. Ensinar e administrar uma instituição só valem com vínculo vivo (`vinculos.ate` vazio). O número da instituição sai do banco, nunca do navegador; quem tem duas só escolhe entre as próprias. `perfis.role` fica como era: decide o segundo fator.
24. **As regras entre linhas moram no banco, em gatilhos** (0009): dono de turma de instituição tem vínculo de professor, aluno sentado tem vínculo de aluno, turma não muda de instituição, vínculo só acaba. Assim valem também para o código de uma versão anterior posta de volta às pressas.
25. **Ninguém é ligado a uma instituição por suposição.** Três provas valem: o professor aceitou a pessoa na turma, a pessoa aceitou o convite pelo próprio e-mail, ou alguém autorizado escreveu. Domínio de e-mail não é prova. Nenhuma rota cria instituição; cadastro público segue fechado.
