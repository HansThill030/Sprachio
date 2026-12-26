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

Injeção de prompt: regras do sistema separadas do texto; resposta escolar validada por esquema e sempre rascunho até o professor aprovar. Um texto com ordem para dar nota máxima foi ignorado pelo modelo real em um teste. Um teste não é garantia.

## Riscos abertos

1. **Gemini na produção atual.** Os termos da API do Gemini excluem aplicativos dirigidos a menores de 18 anos ou que eles provavelmente usem. O site Supabase usa Gemini. O dono precisa avaliar isso, fora desta migração.
2. O modelo respondeu uma vez com o nome `gemma-4-26b-a4b-it-external`. A documentação consultada não explica o sufixo. Confirmar com a Cloudflare onde o texto é processado antes de usar dados reais.
3. PBKDF2 com 100.000 rodadas fica abaixo das 600.000 recomendadas pela OWASP.
4. Fotos vão inteiras ao modelo; a remoção de dados pessoais só age em texto e por padrão simples.
5. A prática monta o prompt no navegador. Quem entrou pode pedir outra coisa ao modelo; regras, cota por pessoa e teto diário limitam o abuso.
6. Primeiro acesso de professor cadastra o TOTP só com a senha.
7. `datenschutz.html` descreve o ambiente Supabase. Revisão jurídica pendente, com atenção a menores.
