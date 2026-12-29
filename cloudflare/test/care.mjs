// node test/care.mjs   Daily copy and restore, warnings, and a disaster: copy -> new empty database -> every row equal.
import assert from 'node:assert/strict';
import { localD1 } from './local.mjs';
import { backup, warnings } from '../src/care.mjs';
import { restore } from '../scripts/restore.mjs';
import { iso } from '../src/day.mjs';

const store = new Map(), STORAGE = { put: async (k, v) => { store.set(k, v); }, list: async ({ prefix }) => ({ objects: [...store.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }), delete: async ks => { ks.forEach(k => store.delete(k)); } };
const DB = localD1(), env = { DB, STORAGE }, q = (s, ...a) => DB.prepare(s).bind(...a).run(), id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), at = iso();
for (const [n, name, role] of [[1, "Prof. O'Neill", 'teacher'], [2, 'Lena „Ü“\n2', 'student']]) {
  await q('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)', id(n), name, `p${n}@example.test`, at);
  await q('INSERT INTO perfis(user_id,nome,role,updated_at) VALUES(?1,?2,?3,?4)', id(n), name, role, at);
}
await q('INSERT INTO turmas(id,professor_id,nome,codigo) VALUES(?1,?2,?3,?4)', id(10), id(1), 'Azul', 'ABC234');
await q('INSERT INTO turma_membros(turma_id,user_id,joined_at) VALUES(?1,?2,?3)', id(10), id(2), at);
await q("INSERT INTO session(id,token,userId,expiresAt,createdAt,updatedAt,aal) VALUES('s','segredo-de-sessao',?1,?2,?2,?2,1)", id(2), at);
store.set('backup/2020-01-01.json', '{}');
const done = await backup(env);
assert.equal(done.removed, 1); assert.deepEqual([...store.keys()], ['backup/' + at.slice(0, 10) + '.json']);
const text = store.get(done.key); assert.ok(!text.includes('segredo-de-sessao'), 'sessions are not copied');
const data = JSON.parse(text), { db } = restore(data);
for (const [t, rows] of Object.entries(data.tables)) assert.deepEqual(db.prepare(`SELECT * FROM "${t}"`).all().map(r => ({ ...r })).map(r => JSON.stringify(r)).sort(), rows.map(r => JSON.stringify(r)).sort(), t);
assert.throws(() => restore({ ...data, counts: { ...data.counts, turmas: 2 } }), /Count differs/);
assert.throws(() => restore({ ...data, tables: { ...data.tables, turma_membros: [{ turma_id: id(99), user_id: id(2), joined_at: at }] } }), /FOREIGN KEY/);
assert.deepEqual(await warnings(env), []);
await q('INSERT INTO mail_day(day,sent) VALUES(?1,60)', at.slice(0, 10)); await q('INSERT INTO ai_global_day(day,calls,tokens) VALUES(?1,350,0) ON CONFLICT(day) DO UPDATE SET calls=350', at.slice(0, 10));
const w = await warnings(env); assert.equal(w.length, 2, w.join()); assert.ok(!/example\.test/.test(w.join()));
console.log('daily copy, restore and warnings: ok');
