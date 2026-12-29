// Supabase (PostgreSQL) -> D1. Reads the source, writes files. Never writes to a database by itself.
//   node scripts/migrate.mjs export   <dir>              source in env SOURCE_URL, read-only transaction
//   node scripts/migrate.mjs plan     <dir>              export.json -> import.sql, rollback.sql, report.json
//   node scripts/migrate.mjs verify   <dir> <d1.sqlite>  compares a D1 copy (wrangler d1 export) with the export
//   node scripts/migrate.mjs delta    <dir> <older dir>  delta.sql: only what changed since the older load; safe to run again after a cut
//   node scripts/migrate.mjs reconcile <dir> <d1.sqlite> names every row that is missing, extra or different, without its content
//   node scripts/migrate.mjs back     <dir> <d1.sqlite>  back.sql: work done in D1 after the switch, for Supabase
// freeze.sql stops writing in Supabase before the last export; back.sql or unfreeze.sql opens it again.
// Files hold personal data: keep <dir> outside the repository and delete it afterwards.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), MAX = 95000; // D1 takes statements up to 100 KB
const P = 'public.', AI = 'sprach_ai_private.';
// Target table: [source, key], parents first. Not copied on purpose: password hashes, sessions, second factors, consent (new
// provider, new consent), AI quotas, class AI allowlist, open AI attempts.
const TABLES = {
  user: [null, 'id'], account: [null, 'id'], perfis: [P + 'perfis', 'user_id'], professores: [P + 'professores', 'user_id'],
  turmas: [P + 'turmas', 'id'], turma_membros: [P + 'turma_membros', 'turma_id,user_id'], aufgabas_turma: [P + 'aufgabas_turma', 'id'],
  entregas_turma: [P + 'entregas_turma', 'id'], historico: [P + 'historico', 'id'], erros_aprendizagem: [P + 'erros_aprendizagem', 'id'],
  vocabulario: [P + 'vocabulario', 'id'], rascunhos: [P + 'rascunhos', 'user_id'], progresso_resumos: [P + 'progresso_resumos', 'user_id'],
  uso_diario: [P + 'uso_diario', 'user_id,dia'], modellsaetze: [P + 'modellsaetze', 'id'], audit_logs: [P + 'audit_logs', 'id'],
  privacy_events: [AI + 'privacy_events', 'request_id'], privacy_requests: [AI + 'privacy_requests', 'request_id'],
  ai_school_review_versions: [AI + 'school_review_versions', 'delivery_id,version']
};
const AUTH = {
  'auth.users': 'id,email,email_confirmed_at,created_at,updated_at,banned_until,deleted_at,is_anonymous', // no password hash
  'auth.identities': 'user_id,provider,provider_id,created_at,updated_at',
  'auth.mfa_factors': 'user_id,status'
};
const quote = v => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : "'" + String(v).replaceAll("'", "''") + "'";
const name = t => t === 'user' ? '"user"' : t;
const keyOf = (t, r) => TABLES[t][1].split(',').map(k => r[k]).join('|');
const keySql = t => TABLES[t][1].split(',').join("||'|'||");

export function emptyTarget() {
  const db = new DatabaseSync(':memory:'), dir = join(here, '../migrations');
  db.exec('PRAGMA foreign_keys=ON');
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(join(dir, f), 'utf8'));
  return db;
}

export function exportSource(url) {
  const u = new URL(url), of = decodeURIComponent; // through the environment, so the password is not in the process list
  const login = { PGHOST: u.searchParams.get('host') || u.hostname, PGPORT: u.port || '5432', PGUSER: of(u.username), PGPASSWORD: of(u.password), PGDATABASE: u.pathname.slice(1) || 'postgres', PGSSLMODE: u.searchParams.get('host') ? 'disable' : 'require' };
  const tables = { ...AUTH, ...Object.fromEntries(Object.values(TABLES).filter(([s]) => s).map(([s]) => [s, '*'])) };
  const psql = sql => execFileSync('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], {
    input: 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\nSET LOCAL row_security=off;\n' + sql + '\nCOMMIT;\n', // row_security=off fails instead of hiding rows
    env: { ...process.env, ...login, PGCLIENTENCODING: 'UTF8' }, maxBuffer: 2 ** 30, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit']
  }).trim();
  const present = new Set(psql(Object.keys(tables).map(t => `SELECT ${quote(t)} WHERE to_regclass(${quote(t)}) IS NOT NULL;`).join('\n')).split('\n'));
  if (!present.has('auth.users') || !present.has('public.perfis')) throw new Error('This is not the Sprachio database');
  // One statement, so every table comes from the same instant.
  return JSON.parse(psql(`SELECT json_build_object('_frozen',to_regproc('migration_freeze.stop') IS NOT NULL,'_columns',(SELECT json_object_agg(t,c) FROM (SELECT table_schema||'.'||table_name t,json_agg(column_name) c FROM information_schema.columns WHERE table_schema='public' AND is_generated='NEVER' GROUP BY 1) x),` + Object.keys(tables).filter(t => present.has(t))
    .map(t => `${quote(t)},(SELECT coalesce(json_agg(x),'[]') FROM (SELECT ${tables[t]} FROM ${t}) x)`).join(',') + ');'));
}

const imported = (t, col) => `${col} IN(SELECT k FROM migration_import WHERE t='${t}')`;
// Rows that an imported person or class got after the import.
const LATER = Object.entries({ historico: 'user_id', erros_aprendizagem: 'user_id', vocabulario: 'user_id', rascunhos: 'user_id', turmas: 'professor_id', entregas_turma: 'aluno_id', turma_membros: 'user_id' })
  .map(([t, col]) => `(SELECT count(*) FROM ${t} WHERE ${imported('user', col)} AND NOT (${imported(t, keySql(t))}))`)
  .concat(`(SELECT count(*) FROM turma_membros WHERE ${imported('turmas', 'turma_id')} AND NOT (${imported('turma_membros', keySql('turma_membros'))}))`,
    `(SELECT count(*) FROM aufgabas_turma WHERE ${imported('turmas', 'turma_id')} AND NOT (${imported('aufgabas_turma', 'id')}))`);
const stopIf = counts => `SELECT CASE WHEN ${counts.join('+')}>0 THEN abs(-9223372036854775807-1) END;`; // integer overflow is the only way to stop in plain SQL

export function plan(source) {
  const db = emptyTarget(), rows = {}, problems = [], notes = [], missing = [];
  const time = v => v ? new Date(v).toISOString() : null;
  const users = new Map((source['auth.users'] || []).map(u => [u.id, u]));
  const profiles = new Map(source['public.perfis'].map(p => [p.user_id, p]));
  const skip = new Set();
  for (const u of users.values()) {
    if (u.deleted_at || u.is_anonymous || !u.email) { skip.add(u.id); notes.push({ user: u.id, note: u.deleted_at ? 'deleted in the source' : 'no e-mail' }); }
    if (!profiles.has(u.id) && !skip.has(u.id)) { profiles.set(u.id, { user_id: u.id, nome: null, role: 'student', updated_at: u.created_at }); notes.push({ user: u.id, note: 'had no profile, created as student' }); }
  }
  const live = [...users.values()].filter(u => !skip.has(u.id));
  rows.user = live.map(u => ({ id: u.id, name: profiles.get(u.id).nome || '', email: u.email.toLowerCase(), emailVerified: u.email_confirmed_at ? 1 : 0, image: null, createdAt: time(u.created_at), updatedAt: time(u.updated_at || u.created_at) }));
  // The Google subject is the only thing that may link a Google login to an account.
  rows.account = (source['auth.identities'] || []).filter(i => i.provider === 'google' && users.get(i.user_id)?.email_confirmed_at && !skip.has(i.user_id))
    .map(i => ({ id: 'google:' + i.provider_id, accountId: i.provider_id, providerId: 'google', userId: i.user_id, createdAt: time(i.created_at), updatedAt: time(i.updated_at || i.created_at) }));
  for (const [t, [from]] of Object.entries(TABLES)) if (from) {
    if (!source[from]) { missing.push(from); rows[t] = []; continue; }
    const input = t === 'perfis' ? [...profiles.values()].map(p => ({ ...p, suspended_at: new Date(users.get(p.user_id)?.banned_until || 0) > new Date() ? time(users.get(p.user_id).updated_at || users.get(p.user_id).created_at) : null })) : source[from];
    const columns = new Map(db.prepare(`PRAGMA table_info(${t})`).all().map(c => [c.name, c.type]));
    const lost = new Set();
    rows[t] = input.map(r => Object.fromEntries(Object.entries(r).flatMap(([k, v]) => {
      if (!columns.has(k)) { if (v !== null) lost.add(k); return []; }
      if (typeof v === 'boolean') v = +v;
      else if (v && typeof v === 'object') v = JSON.stringify(v);
      else if (typeof v === 'string' && /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(v) && /(_at|_em)$/.test(k)) v = time(v);
      return [[k, v]];
    })));
    if (lost.size) problems.push({ table: t, problem: 'columns without a place in D1', columns: [...lost] });
  }
  for (const r of rows.ai_school_review_versions) if (!rows.entregas_turma.some(d => d.id === r.delivery_id)) problems.push({ table: 'ai_school_review_versions', key: keyOf('ai_school_review_versions', r), problem: 'delivery does not exist' });

  // Every row goes through the real constraints before a file is written.
  const statements = [], good = {};
  for (const t of Object.keys(TABLES)) {
    good[t] = [];
    for (const r of rows[t]) {
      const sql = `INSERT INTO ${name(t)}(${Object.keys(r).join(',')}) VALUES(${Object.values(r).map(quote).join(',')});`;
      try {
        if (Buffer.byteLength(sql) > MAX) throw new Error('row larger than D1 accepts');
        db.exec(sql);
        statements.push(sql); good[t].push(r);
      } catch (e) { problems.push({ table: t, key: keyOf(t, r), problem: e.message }); }
    }
  }
  const marks = Object.entries(good).flatMap(([t, list]) => {
    const out = [];
    for (let i = 0; i < list.length; i += 200) out.push(`INSERT INTO migration_import(t,k) VALUES${list.slice(i, i + 200).map(r => `(${quote(t)},${quote(keyOf(t, r))})`).join(',')};`);
    return out;
  });
  const importSql = ['CREATE TABLE migration_import(t TEXT NOT NULL,k TEXT NOT NULL,PRIMARY KEY(t,k)) WITHOUT ROWID;', ...statements, ...marks].join('\n') + '\n';

  const rollbackSql = [stopIf(LATER),
    ...Object.keys(TABLES).reverse().map(t => `DELETE FROM ${name(t)} WHERE ${imported(t, keySql(t))};`), 'DROP TABLE migration_import;'].join('\n') + '\n';

  const mfa = new Set((source['auth.mfa_factors'] || []).filter(f => f.status === 'verified').map(f => f.user_id));
  const google = new Set(good.account.map(a => a.userId));
  const report = {
    counts: Object.fromEntries(Object.keys(TABLES).map(t => [t, { source: rows[t].length, ready: good[t].length }])),
    hashes: Object.fromEntries(Object.keys(TABLES).map(t => [t, digest(t, good[t], db)])),
    accounts: { total: good.user.length, google: google.size, needPasswordLink: good.user.filter(u => !google.has(u.id)).length, enrolSecondFactorAgain: mfa.size, suspended: good.perfis.filter(p => p.suspended_at).length },
    frozen: !!source._frozen, missing, notes, problems
  };
  return { importSql, rollbackSql, report, db };
}

// Same rows, same defaults, same digest: the rows are read back from SQLite on both sides.
function digest(t, list, db) {
  const keys = new Set(list.map(r => keyOf(t, r)));
  return hashRows(t, db.prepare(`SELECT *,${keySql(t)} migration_key FROM ${name(t)}`).all().filter(r => keys.has(r.migration_key)));
}
function hashRows(t, list) {
  const h = createHash('sha256');
  for (const line of list.map(r => JSON.stringify(Object.entries(r).sort(([a], [b]) => a < b ? -1 : 1))).sort()) h.update(line + '\n');
  return h.digest('hex');
}

const rowsOf = (db, t) => new Map(db.prepare(`SELECT * FROM ${name(t)}`).all().map(r => [keyOf(t, r), r]));
const differs = (a, b) => Object.keys(b).filter(k => a[k] !== b[k]);

// From the load of plan `before` to the state of plan `after`. Marks come first and every statement can run twice, so a load
// that was cut is finished by running the same file again. Stops when somebody already uses the new system.
export function delta(before, after) {
  const marks = [], gone = [], put = [], old = [], counts = {};
  for (const t of Object.keys(TABLES)) {
    const a = rowsOf(before.db, t), b = rowsOf(after.db, t), n = counts[t] = { added: 0, changed: 0, removed: 0 };
    for (const [k, r] of b) {
      if (!a.has(k)) { n.added++; marks.push(`INSERT OR IGNORE INTO migration_import(t,k) VALUES(${quote(t)},${quote(k)});`); }
      else if (differs(a.get(k), r).length) n.changed++; else continue;
      put.push(`INSERT INTO ${name(t)}(${Object.keys(r).map(c => `"${c}"`).join(',')}) VALUES(${Object.values(r).map(quote).join(',')}) ON CONFLICT(${TABLES[t][1]}) DO UPDATE SET ${Object.keys(r).map(c => `"${c}"=excluded."${c}"`).join(',')};`);
    }
    const lost = [...a.keys()].filter(k => !b.has(k)); n.removed = lost.length;
    gone.unshift(...lost.map(k => `DELETE FROM ${name(t)} WHERE ${keySql(t)}=${quote(k)};`)); // children first
    old.push(...lost.map(k => `DELETE FROM migration_import WHERE t=${quote(t)} AND k=${quote(k)};`));
  }
  const used = [`(SELECT count(*) FROM account WHERE password IS NOT NULL AND ${imported('user', 'userId')})`, `(SELECT count(*) FROM session WHERE ${imported('user', 'userId')})`];
  const sql = [stopIf([...LATER, ...used]), ...marks, ...gone, ...put, ...old].join('\n') + '\n';
  const proof = emptyTarget(); proof.exec(before.importSql); proof.exec(sql);
  const wrong = verify(after.report, proof); if (wrong.length) throw new Error('Load everything again instead: ' + wrong);
  return { sql, counts };
}

// Keys and column names only, never content.
export function reconcile({ db: want }, d1) {
  return Object.fromEntries(Object.keys(TABLES).map(t => {
    const a = rowsOf(want, t), b = rowsOf(d1, t);
    return [t, { missing: [...a.keys()].filter(k => !b.has(k)), extra: [...b.keys()].filter(k => !a.has(k)),
      different: [...a].flatMap(([k, r]) => { const c = b.has(k) ? differs(b.get(k), r) : []; return c.length ? [{ key: k, columns: c }] : []; }) }];
  }));
}

// Everything that changed in D1 since the import, as PostgreSQL. Supabase must still be frozen: the first statement fails if not.
// People who joined after the switch have no Supabase account; they and what depends on them are listed, not written.
export function back(planned, columns, d1) {
  const sql = [], removed = [], absent = new Set(), left = {}, state = reconcile(planned, d1);
  const text = v => v === null ? 'NULL' : "'" + String(v).replaceAll("'", "''") + "'"; // every literal is quoted, PostgreSQL turns it into the column's type
  for (const [t, [from]] of Object.entries(TABLES)) {
    const { extra, different, missing } = state[t];
    if (t === 'user') { extra.forEach(k => absent.add(k)); if (extra.length) left.user = extra; continue; }
    if (!from?.startsWith(P)) { if (extra.length + different.length) left[t] = [...extra, ...different.map(d => d.key)]; continue; }
    const now = rowsOf(d1, t), key = TABLES[t][1];
    for (const k of [...extra, ...different.map(d => d.key)]) {
      const r = now.get(k);
      if (Object.values(r).some(v => absent.has(v))) { absent.add(k); (left[t] ||= []).push(k); continue; }
      const cols = Object.keys(r).filter(c => columns[from]?.includes(c)), rest = cols.filter(c => !key.split(',').includes(c));
      if (!cols.length) throw new Error('No columns known for ' + from);
      sql.push(`INSERT INTO ${from}(${cols.map(c => `"${c}"`).join(',')}) VALUES(${cols.map(c => text(r[c])).join(',')}) ON CONFLICT(${key}) DO ${rest.length ? 'UPDATE SET ' + rest.map(c => `"${c}"=excluded."${c}"`).join(',') : 'NOTHING'};`);
    }
    removed.unshift(...missing.map(k => `DELETE FROM ${from} WHERE ${key.split(',').map((c, i) => `"${c}"=${text(k.split('|')[i])}`).join(' AND ')};`));
  }
  // Triggers of the old site write rows of their own (one indexes the mistakes of each new text); here every row already comes from D1.
  const switchTriggers = to => Object.values(TABLES).filter(([f]) => columns[f]).map(([f]) => `ALTER TABLE ${f} ${to} TRIGGER USER;`);
  left.erasedAccounts = state.user.missing; // erased on request after the switch: erase in Supabase too
  return { sql: ['BEGIN;', 'SET LOCAL client_min_messages=warning;', 'DROP SCHEMA migration_freeze CASCADE;', 'SET LOCAL standard_conforming_strings=on;', "SET LOCAL timezone='UTC';", ...switchTriggers('DISABLE'), ...removed, ...sql, ...switchTriggers('ENABLE'), 'COMMIT;'].join('\n') + '\n', left };
}

export function verify(report, db) {
  const wrong = [];
  for (const t of Object.keys(TABLES)) {
    const list = db.prepare(`SELECT *,${keySql(t)} migration_key FROM ${name(t)} WHERE ${keySql(t)} IN(SELECT k FROM migration_import WHERE t=?)`).all(t);
    if (list.length !== report.counts[t].ready) wrong.push(`${t}: ${list.length} rows, expected ${report.counts[t].ready}`);
    else if (hashRows(t, list) !== report.hashes[t]) wrong.push(t + ': content differs');
  }
  const broken = db.prepare('PRAGMA foreign_key_check').all();
  if (broken.length) wrong.push(broken.length + ' broken references');
  const rule = (text, sql) => { const n = db.prepare(sql).get().n; if (n) wrong.push(text + ': ' + n); };
  rule('users without a profile', 'SELECT count(*) n FROM "user" u LEFT JOIN perfis p ON p.user_id=u.id WHERE p.user_id IS NULL');
  rule('classes owned by a pupil', "SELECT count(*) n FROM turmas t JOIN perfis p ON p.user_id=t.professor_id WHERE p.role='student'");
  rule('imported passwords', "SELECT count(*) n FROM account WHERE password IS NOT NULL AND id IN(SELECT k FROM migration_import WHERE t='account')");
  return wrong;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, folder, file] = process.argv.slice(2), dir = folder && resolve(folder);
  if (!dir || !['export', 'plan', 'verify', 'delta', 'reconcile', 'back'].includes(cmd) || (!file && !['export', 'plan'].includes(cmd))) { console.error('See the first lines of this file.'); process.exit(2); }
  if (dir.startsWith(resolve(here, '../..'))) { console.error('Choose a folder outside the repository: the files hold personal data.'); process.exit(2); }
  const again = d => plan(JSON.parse(readFileSync(join(d, 'export.json'), 'utf8'))), copy = () => new DatabaseSync(file, { readOnly: true });
  const at = f => join(dir, f), save = (f, text) => writeFileSync(at(f), text, { mode: 0o600 });
  if (cmd === 'export') {
    if (!process.env.SOURCE_URL) { console.error('Set SOURCE_URL (it is never printed).'); process.exit(2); }
    if (existsSync(at('export.json'))) { console.error('export.json already exists.'); process.exit(2); }
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const data = exportSource(process.env.SOURCE_URL);
    save('export.json', JSON.stringify(data));
    console.log(data._frozen ? 'Supabase is frozen: this can be the last export.' : 'Supabase still takes writes: good for a rehearsal, not for the switch.');
    console.log(Object.fromEntries(Object.entries(data).filter(([t]) => t[0] !== '_').map(([t, r]) => [t, r.length])));
  } else if (cmd === 'plan') {
    const { importSql, rollbackSql, report } = plan(JSON.parse(readFileSync(at('export.json'), 'utf8')));
    save('import.sql', importSql); save('rollback.sql', rollbackSql); save('report.json', JSON.stringify(report, null, 1));
    console.log({ counts: report.counts, accounts: report.accounts, missing: report.missing, notes: report.notes.length, problems: report.problems.length });
    process.exitCode = report.problems.length ? 1 : 0;
  } else if (cmd === 'delta') {
    const { sql, counts } = delta(again(resolve(file)), again(dir));
    save('delta.sql', sql); console.log(Object.fromEntries(Object.entries(counts).filter(([, n]) => n.added + n.changed + n.removed)));
  } else if (cmd === 'reconcile') {
    const state = reconcile(again(dir), copy()); save('reconcile.json', JSON.stringify(state, null, 1));
    const count = Object.entries(state).map(([t, s]) => [t, { missing: s.missing.length, extra: s.extra.length, different: s.different.length }]).filter(([, s]) => s.missing + s.extra + s.different);
    console.log(count.length ? Object.fromEntries(count) : 'identical'); process.exitCode = count.length ? 1 : 0;
  } else if (cmd === 'back') {
    const { sql, left } = back(again(dir), JSON.parse(readFileSync(at('export.json'), 'utf8'))._columns, copy());
    save('back.sql', sql); save('back-left.json', JSON.stringify(left, null, 1));
    console.log('Not written, see back-left.json:', Object.fromEntries(Object.entries(left).map(([t, k]) => [t, k.length])));
  } else {
    const wrong = verify(JSON.parse(readFileSync(at('report.json'), 'utf8')), new DatabaseSync(file, { readOnly: true }));
    console.log(wrong.length ? wrong : 'identical');
    process.exitCode = wrong.length ? 1 : 0;
  }
}
