# Estado da migração

30/12/2026. **Homologação publicada e testada. Migração definitiva não feita: depende do dono.**

| | |
|---|---|
| Endereço | https://sprach-cloudflare-staging.hanspro-030.workers.dev |
| No ar | versão `cee86264` (59), commit `8375aca`: telas novas, marca C3. Código igual ao da 53; as versões 54 a 59 são mudanças de configuração do dono no painel |
| Próxima | candidata no ramo `preparo/v55`: 12 pontos da auditoria da 53, segredos que ficam, teste do aviso ao dono. Sem migração de banco. Espera o sim do dono |
| Pacote | branch `cloudflare-build`, commit `8ef1a10`; cada arquivo no ar conferido por SHA-256 |
| D1 | migrações 0001 a 0008 |
| Turnstile | ligado; segredos herdados da versão anterior |
| IA | Workers AI real |
| Resend | ligado pelo dono em 31/12, 17:12 UTC; convite, senha nova e aviso de troca chegaram na caixa dele |
| Avisos ao dono | `ALERT_EMAIL` como segredo desde 01/01, 00:32 UTC; entrega ainda não testada |
| Google | chaves postas pelo dono em 01/01; login com conta real ainda não conferido |
| Produção, Supabase, DNS, `main` | sem alteração |

**No ar desde 31/12, 21:26 UTC:** versão `46ea8058` (53), commit `8375aca`, pacote `8ef1a10`: marca oficial C3, página inicial nova, 14 e-mails com o logo, e o aparelho só guarda uma versão inteira (TEST_REPORT.md). Modelo de IA, banco e telas de dentro iguais aos da 49. A 49 trouxe: versão `9ac5e799` (49), commit `7c35a4e`, pacote `86949c1`: privacidade, saída sem internet, permissões, simulados e limites da IA (TEST_REPORT.md); remetente de e-mail posto, envio desligado até existir a chave. Aparência, modelo de IA e banco iguais aos da 48. A 48 trouxe: as cinco pendências que restavam da auditoria da versão 44 (TEST_REPORT.md). Aparência, IA e banco iguais aos da 47. A 47 trouxe: a revisão de rascunhos do Codex juntada e os achados da versão 44 fechados (TEST_REPORT.md). Aparência, IA e banco iguais aos da 46. A 46 trouxe o teto de IA de 3.000 neurons por dia. A 45 trouxe: telas novas; o texto que perde para outro aparelho fica guardado 30 dias, com comparar, voltar e juntar; achados das duas revisões independentes corrigidos. O segundo pedido automático à IA está ligado desde as 20:12 UTC, depois do teste com o modelo real. Volta: `7f49addd` (46), sem mexer no banco.

**Ambiente definitivo:** banco e cópias criados na União Europeia, vazios, ensaiados com dados inventados. Ver [MIGRACAO.md](MIGRACAO.md).

## Pendências

Todas em [PENDENCIAS.md](PENDENCIAS.md).
