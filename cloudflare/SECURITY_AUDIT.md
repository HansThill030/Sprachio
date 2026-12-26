# Auditoria de segurança

Feita pelo próprio desenvolvedor da migração, com testes automáticos. Não substitui revisão externa.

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
- Pacote sem credenciais: o GitHub recusa empacotar padrões de chave. O trabalho com permissão de escrita não executa código do npm.
- Sessões e registros sem IP.

## Riscos abertos

1. **Gemini na produção atual**: contraria os termos do Google para menores. Ver PRIVACY.md.
2. O nome `...-external` devolvido pelo modelo não está explicado. Perguntar à Cloudflare antes de dados reais.
3. PBKDF2 com 100.000 rodadas, máximo do Workers, abaixo das 600.000 da OWASP. Já custa mais CPU que o previsto no plano grátis.
4. Fotos e nomes vão ao modelo; a limpeza só tira e-mail, link e telefone.
5. A prática monta o prompt no navegador. Cota por pessoa e teto diário limitam o abuso.
6. O teto diário é um só: poucos alunos podem gastar a IA do dia de todos. A cota é de 40 pedidos por pessoa.
7. Primeiro acesso de professor cadastra o TOTP só com a senha.
8. O repositório é público. Nele não há segredo, mas o código e os documentos são visíveis.
9. Cada push nesta branch e em `cloudflare-build` gera uma prévia na Vercel, por integração que já existia. Não é produção.
