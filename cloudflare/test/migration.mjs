// Migration rehearsal: a throw-away PostgreSQL with invented people -> files -> SQLite built from the D1 migrations.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, chmodSync, chownSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportSource, plan, verify, emptyTarget } from '../scripts/migrate.mjs';
import { localD1, AUTH_SECRET } from './local.mjs';

const results = [], ok = (n, pass, detail) => { results.push(!!pass); process.stdout.write((pass ? 'PASS ' : 'FAIL ') + n + (pass ? '' : ' ' + JSON.stringify(detail)?.slice(0, 600)) + '\n'); };
const bin = '/usr/lib/postgresql/' + readdirSync('/usr/lib/postgresql').sort((a, b) => b - a)[0] + '/bin/';
const dir = mkdtempSync(join(tmpdir(), 'migration-')), root = process.getuid() === 0;
if (root) chownSync(dir, +execFileSync('id', ['-u', 'postgres']), 0);
chmodSync(dir, 0o755);
const pg = (cmd, ...a) => root ? execFileSync('runuser', ['-u', 'postgres', '--', bin + cmd, ...a], { cwd: '/', stdio: 'pipe' }) : execFileSync(bin + cmd, a, { stdio: 'pipe' });
const id = (kind, n) => `${kind.toString(16).padStart(8, '0')}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const q = v => v === null ? 'NULL' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : "'" + (typeof v === 'object' ? JSON.stringify(v) : v).replaceAll("'", "''") + "'";
const insert = (t, r) => `INSERT INTO ${t}(${Object.keys(r).join()}) VALUES(${Object.values(r).map(q).join()});`;
const NASTY = "Ich hab's; -- DROP TABLE historico;\n\t\"Größe\" \\ 😀 <img src=x onerror=alert(1)> ' OR 1=1";

const SCHEMA = `
CREATE SCHEMA auth; CREATE SCHEMA sprach_ai_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,encrypted_password text,email_confirmed_at timestamptz,created_at timestamptz,updated_at timestamptz,banned_until timestamptz,deleted_at timestamptz,is_anonymous boolean NOT NULL DEFAULT false);
CREATE TABLE auth.identities(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users,provider text,provider_id text,created_at timestamptz,updated_at timestamptz);
CREATE TABLE auth.mfa_factors(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users,status text,secret text);
CREATE TABLE perfis(user_id uuid PRIMARY KEY,nome text,updated_at timestamptz DEFAULT now(),role text DEFAULT 'student');
CREATE TABLE professores(user_id uuid PRIMARY KEY);
CREATE TABLE turmas(id uuid PRIMARY KEY,professor_id uuid,nome text,codigo text,created_at timestamptz DEFAULT now(),aberta boolean DEFAULT true);
CREATE TABLE turma_membros(turma_id uuid,user_id uuid,joined_at timestamptz DEFAULT now());
CREATE TABLE aufgabas_turma(id uuid PRIMARY KEY,turma_id uuid,niveau text,aufgabenstellung text,created_at timestamptz DEFAULT now());
CREATE TABLE entregas_turma(id uuid PRIMARY KEY,tarefa_id uuid,turma_id uuid,aluno_id uuid,aluno_email text,texto text,status text,enviado_em timestamptz DEFAULT now(),corrigido_em timestamptz,feedback jsonb);
CREATE TABLE historico(id uuid PRIMARY KEY,created_at timestamptz DEFAULT now(),niveau text,textsorte text,schwierigkeit int,thema text,texto_aluno text,nivel_atingido text,status text,erfuellung text,aufbau text,sprache text,tipp text,korrekturen jsonb,user_id uuid,aufgabe_id uuid);
CREATE TABLE erros_aprendizagem(id uuid PRIMARY KEY,user_id uuid,historico_id uuid,entrega_id uuid,niveau text,categoria text,subcategoria text,original text,correto text,explicacao text,resolvido boolean DEFAULT false,created_at timestamptz DEFAULT now());
CREATE TABLE vocabulario(id uuid PRIMARY KEY,user_id uuid,wort text,bedeutung text,beispiel text,niveau text,intervalo_dias int DEFAULT 1,fator_facilidade numeric DEFAULT 2.5,proxima_revisao date DEFAULT current_date,criado_em timestamptz DEFAULT now());
CREATE TABLE rascunhos(user_id uuid PRIMARY KEY,niveau text,tipo_key text,schwierigkeit int,aufgaba_obj jsonb,texto text,segundos_restantes int,atualizado_em timestamptz DEFAULT now());
CREATE TABLE uso_diario(user_id uuid,dia date,contador int);
CREATE TABLE audit_logs(id uuid PRIMARY KEY,actor_id uuid,action text,target_user_id uuid,metadata jsonb DEFAULT '{}',created_at timestamptz DEFAULT now());
CREATE TABLE sprach_ai_private.privacy_events(request_id uuid PRIMARY KEY,user_id uuid,policy_version text,practice_enabled boolean,school_enabled boolean,created_at timestamptz DEFAULT now());
CREATE TABLE sprach_ai_private.privacy_preferences(user_id uuid PRIMARY KEY,policy_version text,practice_enabled boolean,school_enabled boolean,changed_at timestamptz DEFAULT now());
CREATE TABLE sprach_ai_private.school_review_versions(delivery_id uuid,version int,request_id uuid,actor_id uuid,state text,origin text,feedback jsonb,reason text,created_at timestamptz DEFAULT now());
ALTER TABLE historico ENABLE ROW LEVEL SECURITY;`;

// 1 admin, 2 teachers, 40 pupils, 2 classes. Pupils 1-20 in class 1, 21-40 in class 2.
const U = n => id(1, n), when = '2026-03-04 05:06:07.891234+02', seed = [];
const person = (n, email, role, more = {}, nome = 'Pessoa ' + n) => {
  seed.push(insert('auth.users', { id: U(n), email, encrypted_password: '$2a$10$NEVER-COPY-THIS', email_confirmed_at: when, created_at: when, updated_at: when, ...more }));
  if (role) seed.push(insert('perfis', { user_id: U(n), nome, role }));
};
person(1, 'admin@example.test', 'admin'); person(2, 'Prof.Eins@Example.test', 'teacher', {}, "D'Ávila"); person(3, 'prof2@example.test', 'teacher');
seed.push(insert('auth.mfa_factors', { user_id: U(1), status: 'verified', secret: 'NEVER-COPY-THIS' }), insert('professores', { user_id: U(2) }));
for (const c of [1, 2]) {
  seed.push(insert('turmas', { id: id(2, c), professor_id: U(1 + c), nome: 'Turma ' + c, codigo: 'ABC00' + c, aberta: c === 1 }));
  for (const a of [1, 2]) seed.push(insert('aufgabas_turma', { id: id(3, c * 10 + a), turma_id: id(2, c), niveau: 'B1', aufgabenstellung: NASTY }));
}
for (let i = 1; i <= 40; i++) {
  const u = U(100 + i), c = i <= 20 ? 1 : 2;
  person(100 + i, `aluno${i}@example.test`, 'student');
  seed.push(insert('turma_membros', { turma_id: id(2, c), user_id: u }),
    insert('entregas_turma', { id: id(4, i), tarefa_id: id(3, c * 10 + 1), turma_id: id(2, c), aluno_id: u, aluno_email: `aluno${i}@example.test`, texto: NASTY + i, status: i % 2 ? 'corrigida_professora' : 'enviada', feedback: i % 2 ? { nota: 'ä"\'', n: [1, 2.5, null] } : null }),
    insert('vocabulario', { id: id(6, i), user_id: u, wort: 'Größe', bedeutung: 'tamanho', proxima_revisao: '2026-05-06', fator_facilidade: 2.36 }),
    insert('uso_diario', { user_id: u, dia: '2026-03-04', contador: i }),
    insert('sprach_ai_private.privacy_events', { request_id: id(8, i), user_id: u, policy_version: 'v1', practice_enabled: true, school_enabled: false }),
    insert('sprach_ai_private.privacy_preferences', { user_id: u, policy_version: 'v1', practice_enabled: true, school_enabled: true }));
  for (let h = 0; h < 5; h++) seed.push(insert('historico', { id: id(5, i * 10 + h), created_at: when, niveau: 'B1', textsorte: 'Beitrag', schwierigkeit: 4, texto_aluno: NASTY, korrekturen: [{ original: 'a', korrektur: "b'" }], user_id: u, aufgabe_id: h ? null : id(3, c * 10 + 1) }));
  seed.push(insert('erros_aprendizagem', { id: id(7, i), user_id: u, historico_id: id(5, i * 10), categoria: 'Kasus', original: 'x', resolvido: i % 3 === 0 }));
}
seed.push(insert('sprach_ai_private.school_review_versions', { delivery_id: id(4, 1), version: 0, request_id: id(9, 1), actor_id: U(2), state: 'published', origin: 'manual', feedback: { a: 1 } }),
  insert('audit_logs', { id: id(10, 1), actor_id: U(1), action: 'role', target_user_id: U(2) }),
  insert('rascunhos', { user_id: U(101), niveau: 'B1', tipo_key: 'beitrag', schwierigkeit: 4, aufgaba_obj: { aufgabe: NASTY }, texto: NASTY, segundos_restantes: 10 }));
person(201, 'google@example.test', 'student'); seed.push(insert('auth.identities', { user_id: U(201), provider: 'google', provider_id: '10987654321', created_at: when, updated_at: when }), insert('auth.identities', { user_id: U(101), provider: 'email', provider_id: U(101), created_at: when, updated_at: when }));
person(202, 'suspenso@example.test', 'student', { banned_until: '2999-01-01' });
person(203, 'nao-confirmado@example.test', 'student', { email_confirmed_at: null }); seed.push(insert('auth.identities', { user_id: U(203), provider: 'google', provider_id: '555', created_at: when, updated_at: when }));
person(204, 'sem-perfil@example.test', null);
// What a real database may hold and D1 refuses.
const dirt = [insert('auth.users', { id: U(301), email: 'ALUNO1@example.test', email_confirmed_at: when, created_at: when, updated_at: when }), insert('perfis', { user_id: U(301), nome: 'Repetida', role: 'student' }),
  insert('auth.users', { id: U(302), email: 'apagada@example.test', deleted_at: when, created_at: when, updated_at: when }), insert('auth.users', { id: U(303), email: null, is_anonymous: true, created_at: when, updated_at: when }),
  insert('historico', { id: id(5, 9001), niveau: 'B1', textsorte: 'x', schwierigkeit: 1, user_id: U(999) }), insert('historico', { id: id(5, 9002), niveau: 'B1', textsorte: 'x', schwierigkeit: 1, user_id: U(101), texto_aluno: 'ä'.repeat(60000) }),
  insert('entregas_turma', { id: id(4, 9001), tarefa_id: id(3, 21), turma_id: id(2, 1), aluno_id: U(101), texto: 'x', status: 'enviada' }), insert('turmas', { id: id(2, 9), professor_id: U(2), nome: 'x', codigo: 'ABC001' }),
  insert('sprach_ai_private.school_review_versions', { delivery_id: id(4, 777), version: 0, request_id: id(9, 2), actor_id: U(2), state: 'ai', origin: 'ai', feedback: {} }),
  'ALTER TABLE turmas ADD COLUMN sala text; UPDATE turmas SET sala=\'12\';'];

try {
  pg('initdb', '-D', join(dir, 'data'), '-A', 'trust', '-U', 'postgres', '-E', 'UTF8', '--locale=C');
  pg('pg_ctl', '-D', join(dir, 'data'), '-o', `-k ${dir} -c listen_addresses=''`, '-l', join(dir, 'log'), '-w', 'start');
  const url = `postgresql://postgres@localhost/postgres?host=${encodeURIComponent(dir)}`;
  const psql = sql => execFileSync('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', url], { input: sql, encoding: 'utf8' }).trim();
  psql(SCHEMA + seed.join('\n'));
  const print = () => psql("SELECT md5(string_agg(x::text,'|' ORDER BY x::text)) FROM (SELECT * FROM historico) x") + psql("SELECT sum(n_tup_ins+n_tup_upd+n_tup_del) FROM pg_stat_user_tables");
  const before = print(), source = exportSource(url);
  ok('the source is unchanged', print() === before);
  ok('export holds no password hash and no second factor secret', !JSON.stringify(source).includes('NEVER-COPY-THIS'));
  const { importSql, rollbackSql, report } = plan(source), n = t => report.counts[t].ready;
  ok('clean data: nothing refused', !report.problems.length, report.problems.slice(0, 3));
  ok('every row is planned', n('user') === 47 && n('historico') === 200 && n('entregas_turma') === 40 && n('vocabulario') === 40 && n('perfis') === 47 && n('ai_school_review_versions') === 1, report.counts);
  ok('account report', JSON.stringify(report.accounts) === JSON.stringify({ total: 47, google: 1, needPasswordLink: 46, enrolSecondFactorAgain: 1, suspended: 1 }), report.accounts);

  const DB = localD1(), load = sql => DB.exec('BEGIN;' + sql + 'COMMIT;').catch(async e => { await DB.exec('ROLLBACK'); throw e; });
  // D1 runs an imported file as one transaction.
  const db = { prepare: s => ({ all: (...a) => DB.prepare(s).bind(...a).exec().results, get: (...a) => DB.prepare(s).bind(...a).exec().results[0] }) };
  await DB.exec("INSERT INTO \"user\" VALUES('already-here','Conta de D1','existente@example.test',1,NULL,'2026-01-01','2026-01-01'); INSERT INTO perfis(user_id,role) VALUES('already-here','admin');");
  await load(importSql);
  ok('imported data is identical to the export', !verify(report, db).length, verify(report, db));
  const one = db.prepare('SELECT * FROM historico WHERE id=?').get(id(5, 10));
  ok('text, time and JSON survive', one.texto_aluno === NASTY && one.created_at === '2026-03-04T03:06:07.891Z' && JSON.parse(one.korrekturen)[0].korrektur === "b'", one);
  ok('consent is not carried to the new AI provider', !db.prepare('SELECT count(*) n FROM privacy_preferences').get().n && n('privacy_events') === 40);
  ok('Google links only through the confirmed Google subject', db.prepare("SELECT group_concat(accountId) a FROM account WHERE providerId='google'").get().a === '10987654321');
  ok('a second import changes nothing', await load(importSql).then(() => false, () => true) && !verify(report, db).length);
  await DB.exec(`UPDATE historico SET tipp='x' WHERE id='${id(5, 10)}'`);
  ok('verify notices one changed cell', verify(report, db).join().startsWith('historico'));
  await DB.exec(`UPDATE historico SET tipp=NULL WHERE id='${id(5, 10)}'`);

  let app = null;
  try { app = (await import('../src/worker.mjs')).default; } catch (e) { if (process.env.CI) throw e; process.stdout.write('  no npm packages here, the login part runs in CI\n'); }
  if (app) {
    const mails = [], env = { DB, AUTH_SECRET, AI_PROVIDER: 'mock', MAIL_FROM: 't@example.test', EMAIL: { send: async m => { mails.push(m); } } }, jobs = [];
    const call = async (who, method, path, body) => {
      const r = await app.fetch(new Request('https://sprach.test/api/v1/' + path, { method, headers: { 'Content-Type': 'application/json', Origin: 'https://sprach.test', 'cf-connecting-ip': '192.0.2.1', ...(who?.cookie ? { Cookie: who.cookie } : {}) }, body: body && JSON.stringify(body) }), env, { waitUntil: p => jobs.push(p) });
      const set = r.headers.getSetCookie().pop(); if (who && set) who.cookie = set.split(';')[0];
      return { status: r.status, data: r.status === 204 ? null : await r.json() };
    };
    const enter = async email => {
      const p = {}, password = 'Nova-senha-' + email;
      const old = (await call(null, 'POST', 'auth/login', { email, password })).status;
      await call(null, 'POST', 'auth/forgot', { email }); await Promise.all(jobs);
      const token = mails.filter(m => m.to === email && m.text.includes('#token=')).pop()?.text.split('#token=')[1].slice(0, 64);
      const reset = await call(null, 'POST', 'auth/reset', { token, password });
      return Object.assign(p, { old, reset: reset.status, login: (await call(p, 'POST', 'auth/login', { email, password })).status });
    };
    const a = await enter('aluno1@example.test'), mine = await call(a, 'GET', 'historico');
    ok('pupil: no login before the link, login after it', a.old === 401 && a.reset === 200 && a.login === 200, a);
    ok('pupil sees the own history only', mine.data.length === 5 && mine.data.every(h => h.user_id === U(101)), mine);
    const given = await call(a, 'GET', 'entregas_turma'), rooms = await call(a, 'GET', 'turmas');
    ok('pupil sees the own delivery and class only', given.data.length === 1 && rooms.data.length === 1 && rooms.data[0].id === id(2, 1), [given, rooms]);
    const t = await enter('prof.eins@example.test'), cls = await call(t, 'GET', 'turmas');
    ok('teacher keeps the role and still needs a second factor', t.login === 200 && (cls.status === 403 || cls.data.every(x => x.id === id(2, 1))) && (await call(t, 'POST', 'auth/totp-enroll', {})).status === 200, cls);
    ok('suspended account stays out', (await enter('suspenso@example.test')).login !== 200);
    ok('rollback refuses to destroy work done after the import', await (async () => {
      await DB.exec(`INSERT INTO historico(id,niveau,textsorte,schwierigkeit,user_id) VALUES('novo','B1','x',1,'${U(101)}')`);
      const refused = await load(rollbackSql).then(() => false, () => true), kept = db.prepare('SELECT count(*) n FROM historico').get().n;
      await DB.exec("DELETE FROM historico WHERE id='novo'");
      return refused && kept === 201;
    })());
  }
  await load(rollbackSql);
  const left = db.prepare('SELECT (SELECT count(*) FROM "user")+(SELECT count(*) FROM perfis)+(SELECT count(*) FROM historico)+(SELECT count(*) FROM turmas)+(SELECT count(*) FROM account)+(SELECT count(*) FROM session)+(SELECT count(*) FROM audit_logs) n').get().n;
  ok('rollback leaves exactly what was there before', left === 2 && db.prepare("SELECT email FROM \"user\"").get().email === 'existente@example.test', left);
  await load(importSql);
  ok('import works again after a rollback', !verify(report, db).length);
  ok('Supabase was only read', print() === before);

  // Both systems run side by side: Supabase stays the only one that is written, and D1 is loaded again as often as needed.
  psql(`UPDATE historico SET tipp='mudou' WHERE id='${id(5, 10)}'; DELETE FROM vocabulario WHERE id=(SELECT id FROM vocabulario ORDER BY id LIMIT 1); INSERT INTO historico(id,niveau,textsorte,schwierigkeit,user_id) VALUES('${id(5, 5000)}','B1','Brief',1,'${U(101)}');`);
  const later = plan(exportSource(url)); await load(rollbackSql); await load(later.importSql);
  ok('a later load brings changes, additions and deletions', !later.report.problems.length && !verify(later.report, db).length && verify(report, db).length > 0 && db.prepare('SELECT tipp FROM historico WHERE id=?').get(id(5, 10)).tipp === 'mudou', verify(later.report, db));
  const half = emptyTarget(), lines = later.importSql.split(/;\n(?=INSERT|CREATE)/); half.exec(lines.slice(0, lines.length >> 1).join(';\n') + ';');
  ok('an import cut in the middle is caught by verify', verify(later.report, half).length > 0);
  await load(later.rollbackSql); await load(importSql);

  psql(dirt.join('\n'));
  const bad = plan(exportSource(url)), found = bad.report.problems.map(p => p.table + ' ' + (p.columns || p.key)).sort();
  const expected = ['user ' + U(301), 'perfis ' + U(301), 'historico ' + id(5, 9001), 'historico ' + id(5, 9002), 'entregas_turma ' + id(4, 9001), 'turmas ' + id(2, 9), 'ai_school_review_versions ' + id(4, 777) + '|0', 'turmas sala'].sort();
  ok('dirty data: every bad row is named, no other', JSON.stringify(found) === JSON.stringify(expected), found);
  const target = emptyTarget(); target.exec(bad.importSql);
  ok('the good rows still go in, references stay whole', !verify(bad.report, target).length, verify(bad.report, target));
} catch (e) { ok('rehearsal finished: ' + (e.stderr?.toString() || e.stack).slice(0, 900), false); }
finally { try { pg('pg_ctl', '-D', join(dir, 'data'), '-m', 'immediate', 'stop'); } catch { /* never started */ } rmSync(dir, { recursive: true, force: true }); }
process.stdout.write(results.filter(Boolean).length + '/' + results.length + '\n');
process.exitCode = results.every(Boolean) ? 0 : 1;
