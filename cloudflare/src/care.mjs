// Daily, from the cron trigger: a copy of the database in R2, and a warning to the owner when something needs a person.
import { iso } from './day.mjs';
import { mailer, MAIL_DAY, NOTICE_DAY } from './mail.mjs';

const KEEP_DAYS = 30, DAY = 86400000;
const SKIP = ['session', 'verification', 'auth_rate', 'mail_day']; // short-lived; a restored copy starts without them
// shortcut: whole tables in memory, fine below some tens of MB; page through them when the database grows.
export async function backup(env, now = Date.now()) {
  const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' ORDER BY name").all();
  const names = results.map(r => r.name).filter(n => !SKIP.includes(n));
  const rows = await env.DB.batch(names.map(n => env.DB.prepare(`SELECT * FROM "${n}"`))); // one batch, one instant
  const tables = Object.fromEntries(names.map((n, i) => [n, rows[i].results]));
  const key = `backup/${iso(now).slice(0, 10)}.json`, body = JSON.stringify({ at: iso(now), counts: Object.fromEntries(names.map((n, i) => [n, rows[i].results.length])), tables });
  await env.STORAGE.put(key, body);
  const old = 'backup/' + iso(now - KEEP_DAYS * DAY).slice(0, 10), list = await env.STORAGE.list({ prefix: 'backup/' });
  const gone = list.objects.map(o => o.key).filter(k => k < old);
  if (gone.length) await env.STORAGE.delete(gone);
  return { event: 'backup', key, bytes: body.length, rows: rows.reduce((n, r) => n + r.results.length, 0), removed: gone.length };
}
// Counts only, no names.
export async function warnings(env, now = Date.now()) {
  const since = iso(now - DAY), day = since.slice(0, 10), today = iso(now).slice(0, 10), one = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const [locked, mails, ai, failed, asked, size] = await env.DB.batch([
    one("SELECT count(*) n FROM audit_logs WHERE action='TOTP_LOCKED' AND created_at>?1", since),
    one('SELECT coalesce(max(sent),0) n FROM mail_day WHERE day>=?1', day),
    one('SELECT coalesce(max(calls),0) n FROM ai_global_day WHERE day>=?1 AND day<=?2', day, today),
    one("SELECT count(*) n,coalesce(sum(outcome='failure'),0) bad FROM ai_reservations WHERE day>=?1", day),
    one("SELECT count(*) n FROM privacy_requests WHERE state='pending' AND created_at<?1", iso(now - 7 * DAY)),
    one('SELECT 1 n')
  ]);
  const n = r => r.results[0].n, mb = Math.round((size.meta?.size_after || 0) / 1e6), out = [];
  if (n(locked)) out.push(`Segundo fator bloqueado por muitas tentativas: ${n(locked)}`);
  if (n(mails) >= MAIL_DAY) out.push('Limite diário de e-mail atingido'); else if (n(mails) >= NOTICE_DAY) out.push(`Avisos de turma pararam: ${n(mails)} e-mails no dia`);
  if (n(ai) >= 320) out.push(`Correção automática perto do limite: ${n(ai)} de 400`);
  if (n(failed) >= 10 && failed.results[0].bad / n(failed) > 0.3) out.push(`Correção automática falhando: ${failed.results[0].bad} de ${n(failed)}`);
  if (n(asked)) out.push(`Pedidos de dados esperando há mais de 7 dias: ${n(asked)}`);
  if (mb >= 400) out.push(`Banco com ${mb} MB de 500`);
  return out;
}
export async function care(env) {
  let saved; const found = await warnings(env).catch(e => ['Conferência diária falhou: ' + String(e?.message).slice(0, 80)]);
  try { saved = await backup(env); console.log(JSON.stringify(saved)); } catch (e) { found.push('Cópia de segurança falhou: ' + String(e?.message).slice(0, 80)); }
  if (!found.length) return;
  console.error(JSON.stringify({ event: 'alert', found }));
  const service = env.ALERT_EMAIL && mailer(env);
  if (service) await service.send({ id: crypto.randomUUID(), from: env.MAIL_FROM, to: env.ALERT_EMAIL, subject: 'Sprachio: precisa de atenção', html: '<p>' + found.map(f => f.replace(/[<&]/g, '')).join('</p><p>') + '</p>', text: found.join('\n') });
}
