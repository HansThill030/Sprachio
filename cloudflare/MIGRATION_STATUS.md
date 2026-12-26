# Migração Cloudflare: estado

Atualizado em 26/12/2026. Branch `migration/cloudflare-native`. Regra: só `sprach-cloudflare-staging` recebe deploy.

**Conclusão honesta: homologação funcional; migração não concluída.** Faltam os itens em "Aberto".

## Endereço e recursos

- URL: https://sprach-cloudflare-staging.hanspro-030.workers.dev
- Versão no ar: `af0e0766-e77d-47f9-85e9-0e0f1897472f` (depois dela só mudou configuração de log). Versão antiga, 503: `92654156-347d-440d-9273-25dcdbc8f765`
- D1 `sprach-staging-db`: migrações 0001 e 0002 aplicadas. O schema remoto tem a mesma impressão SHA-256 que o local (51 objetos).
- Segredo `AUTH_SECRET` criado no Worker; ninguém viu o valor.
- KV e R2 estão ligados ao Worker, mas o código não usa nenhum dos dois: nada no produto grava arquivo.

## O que foi testado, e onde

| Prova | Onde | Resultado |
|---|---|---|
| Testes antigos (`tests/`, 10 arquivos) | local, simulados | todos passam |
| Contrato da API (`cloudflare/test/contract.mjs`) | local, SQLite real | 109/109 |
| Mesmo contrato | **remoto**, workerd + D1 real | 109/109, dados de teste removidos |
| Navegador (`cloudflare/test/e2e.mjs`) | local, Chromium | 22/22 |
| Páginas, `/api/health`, 401 sem login, redireciono, 404 de arquivos internos | **remoto**, navegador | ok |
| Fluxo com login no navegador | **remoto** | **não feito** (o dono precisa criar as senhas) |
| Cabeçalhos HTTP e CSP em produção de homologação | remoto | **não conferidos**; o CSP foi testado localmente |

Tempo no servidor no contrato remoto (186 chamadas, uma execução, D1 em ENAM): p50 105 ms, p95 274 ms, login p50 174 ms. Não mede a rede do usuário nem o Brasil.

## Aberto

1. **Push**: os commits não estão no GitHub. A sessão não tinha a conta GitHub ligada.
2. **Better Auth**: não usado. O ambiente não permitia instalar pacotes. Ver DECISIONS.md, item 1.
3. **E-mail**: sem serviço configurado. Cadastro e "esqueci a senha" respondem indisponível no ambiente remoto. Funcionam nos testes com capturador.
4. **Supabase staging** `tgtcqzpmvqdtyacoactx`: não aparece na conta ligada. As funções foram portadas dos SQL em `supabase/staging`; o banco vivo não foi comparado.
5. **IA real**: desligada. Fotos na correção livre também (a função original já as recusa).
6. **modellsaetze** está vazia: a aba "Simulado DSD" não tem conteúdo até importar os modelos.
7. **Exportar/excluir dados**: registra o pedido, como no original. O atendimento é manual.
8. **Login Google e Turnstile**: não implementados. O botão Google fica oculto.
9. `datenschutz.html` ainda cita Supabase, Vercel, Gemini e Analytics. Revisar antes de qualquer usuário real.
10. Latência a partir do Brasil: não medida.

## Bugs achados no código compartilhado

Corrigidos só no build Cloudflare; as páginas originais não foram alteradas.

- `trainer-hub.html` (branch estabilizada, não a `main`) chama `escapeHtml` sem definir. Aluno nunca vê tarefas nem feedback no hub. **Corrigir antes de publicar aquela branch no Supabase.**
- `professor.html`: "Excluir" atividade lê um atributo inexistente e nunca exclui. Cuidado ao corrigir no Supabase: a exclusão em cascata apagaria entregas.
- `historico.html`: se o CDN do gráfico falhar, a lista inteira some. Não corrigido.

## Próxima ação

Ligar o GitHub, enviar a branch, entrar com as três contas de teste e percorrer o fluxo professor/aluno no ambiente remoto.
