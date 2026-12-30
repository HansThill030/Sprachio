// node test/care.mjs   Daily copy and restore, erasure marks, warnings, mail limits: every row comes back equal, except erased people.
import assert from 'node:assert/strict';
import { localD1 } from './local.mjs';
import { backup, warnings, expire, care } from '../src/care.mjs';
import { restore } from '../scripts/restore.mjs';
import { deliver, SIGNUP_DAY, NOTICE_DAY } from '../src/mail.mjs';
import { iso } from '../src/day.mjs';

const DAY = 86400000, store = new Map(), STORAGE = { put: async (k, v) => { store.set(k, v); }, delete: async ks => { for (const k of [].concat(ks)) store.delete(k); }, list: async ({ prefix }) => ({ objects: [...store.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key, uploaded: new Date() })) }) };
const DB = localD1(), env = { DB, STORAGE }, q = (s, ...a) => DB.prepare(s).bind(...a).run(), id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), at = iso();
for (const [n, name, role] of [[1, "Prof. O'Neill", 'teacher'], [2, 'Lena „Ü“\n2', 'student']]) {
  await q('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)', id(n), name, `p${n}@example.test`, at);
  await q('INSERT INTO perfis(user_id,nome,role,updated_at) VALUES(?1,?2,?3,?4)', id(n), name, role, at);
}
await q('INSERT INTO turmas(id,professor_id,nome,codigo) VALUES(?1,?2,?3,?4)', id(10), id(1), 'Azul', 'ABC234');
await q('INSERT INTO turma_membros(turma_id,user_id,joined_at) VALUES(?1,?2,?3)', id(10), id(2), at);
await q("INSERT INTO session(id,token,userId,expiresAt,createdAt,updatedAt,aal) VALUES('s','segredo-de-sessao',?1,?2,?2,?2,1)", id(2), at);
for (const n of [29, 30, 31]) store.set('backup/' + iso(Date.now() - n * DAY).slice(0, 10) + '.json', '{}');
assert.equal(await expire(env), 2, 'thirty days, not thirty-one'); store.clear();
await q("INSERT INTO rascunhos(user_id,niveau,tipo_key,schwierigkeit,aufgaba_obj,texto,segundos_restantes,atualizado_em) VALUES(?1,'B1','x',1,?2,?3,0,?4)", id(2), JSON.stringify({ t: "ü'".repeat(20000) }), 'ä\u0000b'.repeat(15000), at);
const done = await backup(env); assert.deepEqual([...store.keys()], ['backup/' + at.slice(0, 10) + '.json']);
const text = store.get(done.key); assert.ok(!text.includes('segredo-de-sessao'), 'sessions are not copied');
const data = JSON.parse(text), { db, sql } = restore(data);
assert.ok(Math.max(...sql.split(/;\n(?=INSERT|DELETE|CREATE|DROP)/).map(s => Buffer.byteLength(s))) < 100000, 'no statement above what D1 takes');
assert.throws(() => restore({ ...data, tables: { turmas: data.tables.turmas } }), /Missing tables/);
const without = restore(data, ['erased/' + id(2)]).db; assert.deepEqual(without.prepare('SELECT id FROM "user"').all().map(r => r.id), [id(1)], 'an erased person does not come back'); assert.equal(without.prepare('SELECT count(*) n FROM rascunhos').get().n, 0);
for (const [t, rows] of Object.entries(data.tables)) assert.deepEqual(db.prepare(`SELECT * FROM "${t}"`).all().map(r => ({ ...r })).map(r => JSON.stringify(r)).sort(), rows.map(r => JSON.stringify(r)).sort(), t);
assert.throws(() => restore({ ...data, counts: { ...data.counts, turmas: 2 } }), /Count differs/);
assert.throws(() => restore({ ...data, tables: { ...data.tables, turma_membros: [{ turma_id: id(99), user_id: id(2), joined_at: at }] } }), /FOREIGN KEY/);
assert.deepEqual(await warnings(env), []);
await q('INSERT INTO mail_day(day,sent) VALUES(?1,60)', at.slice(0, 10)); await q('INSERT INTO ai_global_day(day,calls,tokens) VALUES(?1,350,0) ON CONFLICT(day) DO UPDATE SET calls=350', at.slice(0, 10));
const w = await warnings(env); assert.equal(w.length, 2, w.join()); assert.ok(!/example\.test/.test(w.join()));
await q('UPDATE ai_global_day SET calls=0'); await q('INSERT INTO ai_neurons_day(day,neurons) VALUES(?1,2500)', at.slice(0, 10));
assert.ok(!(await warnings(env)).some(x => /neurônios/.test(x))); assert.ok((await warnings({ ...env, AI_DAILY_NEURONS: '3000' })).some(x => /2500 de 3000 neurônios/.test(x)), 'the warning follows the budget of the site');
// the whole nightly run, with a bucket that refuses the copy: the owner still hears about it, and old copies still go
const mails = [], say = console.error, log = console.log; console.error = console.log = () => {};
const sick = { ...env, MAIL_FROM: 'a@example.test', ALERT_EMAIL: 'dono@example.test', TURNSTILE_SECRET: 'x', EMAIL: { send: async m => { mails.push(m); } }, STORAGE: { ...STORAGE, put: async () => { throw new Error('no space'); } } };
store.set('backup/2020-01-01.json', '{}'); await care(sick, async () => { throw new Error('locked'); });
assert.ok(!store.has('backup/2020-01-01.json')); assert.match(mails.map(m => m.text).join(), /Limpeza diária falhou: locked/); assert.match(mails.at(-1).text, /Cópia de segurança falhou: no space/);
store.clear(); store.set('backup/' + iso(Date.now() - 3 * DAY).slice(0, 10) + '.json', '{}'); assert.ok((await warnings(sick)).includes('Falta a cópia de segurança de ontem'));
// limits by kind, and a busy mail service
let tries = 0; const c = { env: sick, db: { prepare: s => DB.prepare(s) }, id: 'x' }, to = (kind, n) => q('UPDATE mail_day SET sent=?1', n).then(() => deliver(c, 'x@example.test', kind, 'https://x'));
assert.deepEqual([await to('feedback', NOTICE_DAY), await to('confirm', NOTICE_DAY), await to('confirm', SIGNUP_DAY), await to('recover', SIGNUP_DAY), await to('invite', 100)], [false, true, false, true, false]);
c.env = { ...sick, EMAIL: { send: async m => { mails.push(m); if (++tries < 3) throw new Error('mail 429'); } } }; assert.equal(await to('recover', 1), true); assert.equal(new Set(mails.slice(-3).map(m => m.id)).size, 1, 'a retry keeps its id');
c.env.EMAIL.send = async () => { tries++; throw new Error('mail 422'); }; tries = 0; assert.equal(await to('recover', 1), false); assert.equal(tries, 1);
console.error = say; console.log = log;
console.log('daily copy, restore, erasure marks, warnings and mail limits: ok');
