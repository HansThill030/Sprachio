# Decisões

1. **Autenticação própria, provisória.** O plano escolhia Better Auth, mas não havia acesso ao npm. `src/auth.mjs` usa só Web Crypto: PBKDF2-SHA256 com 100.000 rodadas (abaixo das 600.000 recomendadas pela OWASP; usamos o teto conhecido do Workers), sessão aleatória guardada como hash, cookie HttpOnly. As tabelas têm os nomes e colunas do núcleo do Better Auth para facilitar a troca. Antes de usuários reais: trocar pela biblioteca ou passar por revisão de segurança externa.
2. **Páginas compartilhadas, sem edição.** `build.mjs` gera a versão Cloudflare a partir das páginas originais. Cada ajuste falha o build se o trecho original mudar.
3. **Rotas com nome de tabela e lista fechada.** As páginas já montam filtros no formato PostgREST. Aceitamos só `select`, `order`, `limit`, `eq`, `in` e `is.null`, por tabela e coluna permitidas. Não existe SQL genérico.
4. **Segundo fator por aplicativo (TOTP), exigido no servidor.** O original manda código por e-mail e avisa que isso não é um segundo fator real. Professor e admin sem TOTP não leem dados de turma. Perda do aplicativo: operação manual (OPERATIONS.md).
5. **Conta só nasce após confirmar o e-mail.** Até lá existe apenas um registro temporário, então ninguém reserva o endereço de outra pessoa.
6. **Travas do PostgreSQL viraram `db.batch()`.** Cada comando depende de `changes()=1` do anterior. Conferido no D1 real.
7. **Excluir atividade só sem entregas.** O original apagaria as entregas em cascata.
8. **`erros_aprendizagem` é preenchida ao salvar o histórico.** O hub depende dela e nenhum código do repositório a grava; a regra (categoria = explicação da correção) é inferência nossa. `progresso_resumos` não é usada por nenhuma página e fica vazia.
9. **IA de prática ligada, sempre simulada.** Exige consentimento e respeita a cota. O banco só aceita `provider='mock'`; ligar o Gemini exige migração explícita. O gerador real existe em `supabase/functions/gemini-proxy-v2/adapters.mjs`.
10. **Sem Google Analytics neste ambiente.**
