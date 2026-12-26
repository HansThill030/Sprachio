# Voltar atrás

Só afeta `sprach-cloudflare-staging`. Produção e Supabase não dependem deste Worker.

- **Código**: painel da Cloudflare, Worker, Deployments, escolher a versão anterior. Ou `wrangler rollback <id>`. Versão no ar hoje: `09f77e9a-6f90-4e5f-b5b0-4e9730d4de89`.
- **Banco**: anotar a hora antes de cada migração. `wrangler d1 time-travel restore sprach-staging-db --timestamp <hora>` troca o banco inteiro.
- **Depois da migração 0003**, a versão antiga do código ainda funciona: as colunas novas aceitam vazio. As sessões não passam de uma versão para a outra; todos entram de novo.
- **Desligar a IA real sem novo código**: mudar a variável `AI_PROVIDER` para `mock`.
- **Fechar tudo**: desativar o endereço workers.dev do Worker.
