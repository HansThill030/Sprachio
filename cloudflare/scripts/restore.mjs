// node scripts/restore.mjs <backup.json> <out.sql> <erased.txt>   Turns a daily copy from R2 into SQL for a NEW, empty D1:
//   wrangler d1 create NAME · wrangler d1 migrations apply NAME · wrangler d1 execute NAME --remote --file out.sql
// erased.txt: the names under erased/ in R2, one per line. Those people asked to be deleted and must not come back; pass an empty file when there is none.
// The rows go through the real tables first; the file is written only when every row fits and every count matches.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { emptyTarget } from './migrate.mjs';
import { SKIP } from '../src/care.mjs';
import { ERASE } from '../src/erase.mjs';

const YOUNG = ['avisos', 'convites', 'correcoes', 'escritos', 'instituicoes', 'versoes', 'vinculos']; // copies made before migrations 0007 to 0009 do not have them

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const hex = v => "CAST(X'" + Buffer.from(v).toString('hex') + "' AS TEXT)";
const quote = v => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : String(v).includes('\0') ? hex(String(v)) : "'" + String(v).replaceAll("'", "''") + "'";
const MAX = 90000, bytes = s => Buffer.byteLength(s); // D1 takes statements up to 100 KB; a longer row goes through a helper table, in pieces
function insert(table, row) {
  const cols = Object.keys(row).map(k => `"${k}"`).join(','), one = `INSERT INTO "${table}"(${cols}) VALUES(${Object.values(row).map(quote).join(',')});`;
  if (bytes(one) < MAX) return [one];
  const parts = [], values = Object.values(row).map((v, i) => {
    if (typeof v !== 'string' || v.length < 500) return quote(v);
    const chars = [...v]; for (let at = 0; at < chars.length; at += 10000) parts.push(`INSERT INTO _part VALUES(${i},${at},${quote(chars.slice(at, at + 10000).join(''))});`);
    return `(SELECT group_concat(t,'') FROM (SELECT t FROM _part WHERE c=${i} ORDER BY n))`;
  });
  return ['CREATE TABLE _part(c INTEGER,n INTEGER,t TEXT);', ...parts, `INSERT INTO "${table}"(${cols}) SELECT ${values.join(',')};`, 'DROP TABLE _part;'];
}
export function restore({ counts, tables }, erased = []) {
  const db = emptyTarget(), known = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
  const missing = known.filter(n => !/^sqlite_/.test(n) && !SKIP.includes(n) && !YOUNG.includes(n) && !tables[n]); if (missing.length) throw new Error('Missing tables: ' + missing);
  const parents = n => db.prepare(`PRAGMA foreign_key_list("${n}")`).all().map(f => f.table).filter(t => t !== n), order = [];
  const visit = n => { if (!order.includes(n) && tables[n]) { parents(n).forEach(visit); if (!order.includes(n)) order.push(n); } };
  for (const n of Object.keys(tables)) { if (!known.includes(n)) throw new Error('Unknown table ' + n); visit(n); }
  // The rows are history and come in any order: the rules between them wait outside and come back at the end.
  const rules = db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name").all();
  const sql = [...rules.map(r => `DROP TRIGGER "${r.name}";`), ...[...order].reverse().map(n => `DELETE FROM "${n}";`), // the migrations themselves may have put rows in
    ...order.flatMap(n => tables[n].flatMap(r => insert(n, r))), ...rules.map(r => r.sql + ';')];
  for (const s of sql) db.exec(s);
  for (const n of order) if (db.prepare(`SELECT count(*) n FROM "${n}"`).get().n !== counts[n]) throw new Error('Count differs: ' + n);
  const again = erased.map(e => e.trim().replace(/^erased\//, '')).filter(Boolean).flatMap(id => {
    if (!UUID.test(id)) throw new Error('Not an identifier: ' + id.slice(0, 40));
    return [...ERASE.map(q => `DELETE FROM ${q};`)].map(q => q.replaceAll('?1', `'${id}'`));
  });
  for (const s of again) db.exec(s);
  sql.push(...again);
  if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Broken references');
  return { sql: sql.join('\n') + '\n', db };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [from, to, gone] = process.argv.slice(2);
  if (!gone) { console.error('Three files, see the first lines.'); process.exit(2); }
  const data = JSON.parse(readFileSync(from, 'utf8'));
  writeFileSync(to, restore(data, readFileSync(gone, 'utf8').split('\n')).sql, { mode: 0o600 }); console.log('ready', data.at, data.counts);
}
