# Auditoria de segurança

Duas passagens: testes do próprio desenvolvimento e, em 27/12/2026, revisão independente por um segundo agente de IA, só de leitura, sobre o commit `c45a76b`. Não substitui auditoria humana externa.

## Revisão independente: 0 crítico, 1 alto, 7 médios, 7 baixos

Isolamento entre pessoas, CSRF, SQL, links e repetição de código foram considerados sólidos. Todos os achados foram corrigidos e quase todos têm teste próprio.

| | Achado | Correção |
|---|---|---|
| **Alto** | Pontuação vinda da IA entrava na página como HTML. A política de segurança desta versão já barrava a execução | valor escapado; teste com resposta hostil |
| Médio | Cadastro com o e-mail de outra pessoa e senha do atacante | link pede a senha do cadastro |
| Médio | Tentativas erradas de um atacante trancavam a conta da vítima | limites por rede e pessoa; acertos não contam; prova de humano antes |
| Médio | Professor com turma não podia ser removido | suspender, transferir turma |
| Médio | Aluno removido voltava com o mesmo código | bloqueio por turma, trocar ou fechar código |
| Médio | Dois alunos gastavam a IA do dia de todos | teto por pessoa |
| Médio | Um aluno gastava as escritas do banco do dia | teto diário por pessoa |
| Médio | Nomes de alunos visíveis ao professor sem segundo fator | exige segundo fator |
| Baixos | título do PDF, link secreto no cache do PWA, tempo de resposta denunciando conta, conta de IA para menos, corrida na exclusão, texto deixado em computador compartilhado, conta Google sem senha | corrigidos |

**O achado alto existe também na produção atual**, que usa o mesmo trecho e não tem essa política de segurança. Nada foi mudado lá. Correção: `js/app.js` e `freie-korrektur.html` desta branch.

## Autenticação: o que mudou

| Antes (código próprio) | Agora |
|---|---|
| sessão, cookie e login escritos à mão | Better Auth 1.7.32 |
| token de sessão como hash no banco | token no banco, cookie assinado com `AUTH_SECRET`; a linha do banco sozinha não entra |
| sem prova de humano | Turnstile em cadastro, login e recuperação, quando configurado; falha fechado |
| sem Google | Google com state e PKCE, quando configurado |

Continua nosso: conta só nasce após confirmar o e-mail (evita reservar o endereço de outra pessoa), links de uso único guardados como hash, TOTP ligado à sessão, senha em PBKDF2-SHA256 com 100.000 rodadas. As rotas internas da biblioteca não são expostas; só o retorno do Google.

## Verificado por teste

CSRF, cookie HttpOnly/SameSite/`__Host-`, assinatura alterada, expiração, revogação ao sair, trocar senha e mudar papel, repetição de link e de código, enumeração de contas, limite de tentativas, injeção SQL em filtro, ordem e coluna, XSS em texto de aluno e nome de turma, acesso entre alunos, turmas e professores, autopromoção, convite de administrador, foto falsa, exclusão de conta de equipe, cota sob concorrência.

Injeção de prompt: regras do sistema separadas do texto; resposta escolar validada por esquema e sempre rascunho até o professor aprovar. Ordens dentro do texto foram ignoradas pelo modelo real em todos os testes lidos. Não é garantia.

## Refeito no Worker real em 26/12/2026

- Contrato inteiro no D1 real, inclusive isolamento entre alunos, turmas e professores, e concorrência.
- Turnstile: sem token e com token inventado, recusa. Navegador automático não passou.
- Pacote sem credenciais: o GitHub recusa empacotar padrões de chave. O pacote nasce separado dos testes, com ações fixadas por commit; o trabalho com permissão de escrita não executa código do npm.
- Sessões e registros sem IP.

## Riscos abertos

1. **Gemini na produção atual** contraria os termos do Google para menores (PRIVACY.md), e o achado alto acima continua lá.
2. O nome `...-external` devolvido pelo modelo não está explicado. Está na carta à Cloudflare.
3. PBKDF2 com 100.000 rodadas, máximo do Workers, abaixo das 600.000 da OWASP.
4. Fotos e nomes vão ao modelo; a limpeza só tira e-mail, link e telefone.
5. A prática monta o prompt no navegador. Tetos por pessoa e por dia limitam o abuso.
6. Primeiro acesso de professor cadastra o segundo fator só com a senha.
7. Com e-mail ligado, muitos cadastros podem gastar a cota do dia e atrasar recuperações de senha.
8. O segundo fator limita tentativas a cada 15 minutos, sem alerta ao dono.
9. O repositório é público. Nele não há segredo, mas código e documentos são visíveis. Cada push gera prévia na Vercel, por integração antiga.
