// Daily, from the cron trigger: a copy of the database in R2, and a warning to the owner when something needs a person.
import { iso, dayCap } from './day.mjs';
import { mailer, MAIL_DAY, NOTICE_DAY, SIGNUP_DAY } from './mail.mjs';

const KEEP_DAYS = 30, DAY = 86400000;
export const SKIP = ['session', 'verification', 'auth_rate', 'mail_day']; // short-lived; a restored copy starts without them
// shortcut: whole tables in memory, fine up to some 20 MB (then `warnings` says so); page through them after that.
export async function backup(env, now = Date.now()) {
  const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' ORDER BY name").all();
  const names = results.map(r => r.name).filter(n => !SKIP.includes(n));
  const rows = await env.DB.batch(names.map(n => env.DB.prepare(`SELECT * FROM "${n}"`))); // one batch, one instant
  const tables = Object.fromEntries(names.map((n, i) => [n, rows[i].results]));
  const key = `backup/${iso(now).slice(0, 10)}.json`, body = JSON.stringify({ at: iso(now), counts: Object.fromEntries(names.map((n, i) => [n, rows[i].results.length])), tables });
  await env.STORAGE.put(key, body);
  return { event: 'backup', key, bytes: body.length, rows: rows.reduce((n, r) => n + r.results.length, 0) };
}
// On its own, so that a failing copy never keeps old ones alive. Erasure marks outlive every copy that could hold the person.
export async function expire(env, now = Date.now()) {
  const day = n => iso(now - n * DAY).slice(0, 10), all = async prefix => { const out = []; let cursor; do { const l = await env.STORAGE.list({ prefix, cursor }); out.push(...l.objects); cursor = l.truncated ? l.cursor : null; } while (cursor); return out; };
  const gone = [...(await all('backup/')).filter(o => o.key.slice(7, 17) <= day(KEEP_DAYS)), ...(await all('erased/')).filter(o => iso(+new Date(o.uploaded)).slice(0, 10) < day(KEEP_DAYS + 2))].map(o => o.key);
  for (let i = 0; i < gone.length; i += 1000) await env.STORAGE.delete(gone.slice(i, i + 1000));
  return gone.length;
}
// Counts only, no names.
export async function warnings(env, now = Date.now()) {
  const since = iso(now - DAY), day = since.slice(0, 10), today = iso(now).slice(0, 10), one = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const [locked, mails, ai, failed, asked, brain, size] = await env.DB.batch([
    one("SELECT count(*) n FROM audit_logs WHERE action='TOTP_LOCKED' AND created_at>?1", since),
    one('SELECT coalesce(max(sent),0) n FROM mail_day WHERE day>=?1', day),
    one('SELECT coalesce(max(calls),0) n FROM ai_global_day WHERE day>=?1 AND day<=?2', day, today),
    one("SELECT count(*) n,coalesce(sum(outcome='failure' OR outcome IS NULL AND dispatch_at<?2),0) bad FROM ai_reservations WHERE day>=?1", day, iso(now - 3600000)), // no outcome after an hour: cut off
    one("SELECT count(*) n FROM privacy_requests WHERE state='pending' AND created_at<?1", iso(now - 7 * DAY)),
    one('SELECT coalesce(max(neurons),0) n FROM ai_neurons_day WHERE day>=?1', day),
    one('SELECT 1 n')
  ]);
  const n = r => r.results[0].n, mb = Math.round((size.meta?.size_after || 0) / 1e6), out = [];
  if (n(locked)) out.push(`Segundo fator bloqueado por muitas tentativas: ${n(locked)}`);
  if (n(mails) >= MAIL_DAY) out.push('Limite diário de e-mail atingido');
  else if (n(mails) >= SIGNUP_DAY) out.push(`Cadastros e avisos de turma pararam: ${n(mails)} e-mails no dia`);
  else if (n(mails) >= NOTICE_DAY) out.push(`Avisos de turma pararam: ${n(mails)} e-mails no dia`);
  const cap = dayCap(env);
  if (n(ai) >= 320 || cap && n(brain) >= cap * .8) out.push(`Correção automática perto do limite: ${n(ai)} de 400 pedidos, ${Math.round(n(brain))} de ${cap} neurônios`);
  if (n(failed) >= 10 && failed.results[0].bad / n(failed) > 0.3) out.push(`Correção automática falhando: ${failed.results[0].bad} de ${n(failed)}`);
  if (n(asked)) out.push(`Pedidos de dados esperando há mais de 7 dias: ${n(asked)}`);
  if (mb >= 20) out.push(`Banco com ${mb} MB: a cópia diária precisa ser feita em partes`);
  if (mailer(env) && !env.TURNSTILE_SECRET) out.push('Cadastro aberto sem Turnstile');
  const copies = (await env.STORAGE.list({ prefix: 'backup/' })).objects.map(o => o.key); // also catches a copy that died without a word
  if (copies.some(k => k < `backup/${today}`) && !copies.includes(`backup/${iso(now - DAY).slice(0, 10)}.json`)) out.push('Falta a cópia de segurança de ontem');
  return out;
}
// The one way to the owner. The address is set on the Worker, never in the code, and no answer or log line repeats it.
export async function tellOwner(env, subject, lines) {
  const service = env.ALERT_EMAIL && mailer(env);
  if (!service) return 'off';
  try {
    await service.send({ id: crypto.randomUUID(), from: env.MAIL_FROM, to: env.ALERT_EMAIL, subject, html: '<p>' + lines.map(f => f.replace(/[<&]/g, '')).join('</p><p>') + '</p>', text: lines.join('\n') });
    return 'mailed';
  } catch (e) { console.error(JSON.stringify({ event: 'alert_mail_failed', reason: String(e?.message).replaceAll(env.ALERT_EMAIL, '…').slice(0, 80) })); return 'failed'; }
}
// Warnings leave before the heavy copy starts. Every part fails alone and says so.
export async function care(env, cleanup) {
  const say = async found => {
    if (!found.length) return;
    console.error(JSON.stringify({ event: 'alert', found }));
    await tellOwner(env, 'Sprachio: precisa de atenção', found);
  };
  const late = [], part = async (name, f) => { try { return await f(); } catch (e) { late.push(name + ' falhou: ' + String(e?.message).slice(0, 80)); } };
  if (cleanup) await part('Limpeza diária', () => cleanup(env.DB));
  await part('Apagar cópias vencidas', () => expire(env));
  await say([...await part('Conferência diária', () => warnings(env)) || [], ...late.splice(0)]);
  const saved = await part('Cópia de segurança', () => backup(env));
  if (saved) console.log(JSON.stringify(saved));
  await say(late);
}
