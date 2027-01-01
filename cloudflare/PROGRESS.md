# Diário

**26/12/2026, tarde.** API, autenticação própria, build sem Supabase. Publicado em homologação. 109/109 no D1 real.

**26/12/2026, noite.**
- `f1aba33` em `improvement/sprach-stabilization`: `escapeHtml` definido no hub. Commit isolado, sem merge.
- `53cd4da`: Better Auth, Workers AI com foto, Turnstile, Google, Brevo, administração, exportação, mutação, navegador ampliado.
- `202de22`: exclusão de conta apaga todas as linhas dependentes.
- `ffffea7`: lockfile, testes de aprovação e de consentimento do aluno.
- `c0b2d8a` e seguinte: rótulos, tema escuro, largura em 360 px, estes documentos.

**26/12/2026, noite, publicação autorizada.**
- `2535cce`: pacote na branch `cloudflare-build`.
- D1: cópia no R2, migração 0003 aplicada, desfeita e reaplicada como ensaio.
- `ec0052e`: contrato em duas metades, por limite do plano grátis.
- `1357aa4` a `c9626eb`: jornadas no site publicado, sem segredo em log.
- `9d0372e`, `5b3a6a8`: botões só ativos quando funcionam.
- `288ea73`: sem IP em sessão e registro, página de privacidade correta, relatórios.
- `4de0026`: formato imposto na correção escolar. **Publicado.**
- `5d14eb6`: teste do Turnstile.

**27/12/2026, preparação para produção.**
- `7c6a919`: correções da revisão independente, fontes e gráfico locais, migração 0004.
- Matriz de navegadores, WCAG, Safari real e simuladores; pacote separado dos testes.
- Ferramenta Supabase para D1 com ensaio.
- `93ae8c1`: letra ambígua em foto não vira erro do aluno.
- `8356b1b`: banco ocupado, esperar e repetir. **Publicado.**
- Carga até 500 alunos, bateria de IA, letra de mão, leis, custos e carta.

**27/12/2026, tarde, fechamento provisório da infraestrutura.**
- Checkpoint: commit, versão, pacote e cópia do banco no R2 (ROLLBACK.md).
- Conferido: a produção serve o commit `5b8f247`, de `improvement/v2-foundation`, e **não** o de `main`.
- Documentos reunidos em README.md, PENDENCIAS.md e ETAPA_3_REDESIGN.md.

**Próxima ação exata:** decisões da Etapa 3, no fim de ETAPA_3_REDESIGN.md.

**29/12/2026.**
- E-mails num arquivo só, pelo Resend, desligado até existir a chave. Limite por dia, três tentativas, sem envio em dobro.
- Cópia diária no R2, 30 dias, com volta testada. Conta excluída não volta com a cópia.
- Aviso ao dono quando a cópia falha ou o uso passa do normal.
- Teste de IA que qualquer pessoa pode repetir: `bench/`.
- `fe2c812`: revisão independente, 13 falhas corrigidas. **Publicado.**
- 30/12, `a1a56cd`: telas novas, todas as áreas. Migração 0007. **Publicado.** Dados de exemplo na homologação: uma turma, quatro atividades, duas entregas.
- 30/12, `414b35b`: três proteções vindas da correção do Codex na produção (`codex/production-draft-hotfix`), refeitas para as telas novas: outra pessoa no mesmo navegador; dois aparelhos no mesmo texto; rascunho só some se for o mesmo. Página da turma e detalhes como no Penpot. Resposta cortada não vira lista vazia. **Publicado.**
- 31/12, `674fd62`: revisão `700a49b` do Codex juntada, com o que faltava dos achados da versão 44. **Publicado.**
- 30/12, `39a4535`: versões guardadas por 30 dias, com comparar, voltar e juntar, no texto do aluno e na correção do professor; migração 0008; achados da revisão independente; a suíte dela roda a cada envio. **Publicado.**
- 31/12, `5987ded`: versões de correção só para quem corrige aquele texto; correção de outro aparelho não some ao publicar; relógio para antes da entrega; sair sem internet fecha a conta no aparelho. **Publicado.**
- 31/12, `7c35a4e`: nome do aluno excluído sai dos avisos; turma arquivada fica fechada; senha nova cancela troca de e-mail aberta; simulado devolvido pode ser refeito e recarregar não dá tempo; tetos da IA valem em zero e por pessoa; sair sem internet termina sozinho. Resend, segundo administrador e publicação automática prontos, à espera do dono. **Publicado.**
- 31/12, `8375aca`: marca C3 no site, nos ícones e nos 14 e-mails; página inicial sem o exemplo inventado; o aparelho só guarda uma versão inteira. O dono ligou o Resend. **Publicado.**
- 31/12, ramo `preparo/alertas`: o que o dono guarda no Worker vai junto em cada publicação, sempre como segredo; botão de aviso de teste no Registro. O dono viu chegar convite, senha nova e aviso de troca, e pôs `ALERT_EMAIL`. **Não publicado.**
- 01/01/2027, ramo `preparo/v55` (contém `preparo/alertas`): os 12 pontos que ficaram da auditoria da versão 53, cada um com teste que falha no código anterior. TEST_REPORT.md. Publicado em 01/01, 16:08 UTC: versão 60, com a IA desligada.
