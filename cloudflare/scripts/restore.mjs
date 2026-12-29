// node scripts/restore.mjs <backup.json> <out.sql>   Turns a daily copy from R2 into SQL for a NEW, empty D1:
//   wrangler d1 create NAME · wrangler d1 migrations apply NAME · wrangler d1 execute NAME --remote --file out.sql
// The rows go through the real tables first; the file is written only when every row fits and every count matches.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { emptyTarget } from './migrate.mjs';

const quote = v => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : "'" + String(v).replaceAll("'", "''") + "'";
export function restore({ counts, tables }) {
  const db = emptyTarget(), known = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
  const parents = n => db.prepare(`PRAGMA foreign_key_list("${n}")`).all().map(f => f.table).filter(t => t !== n), order = [];
  const visit = n => { if (!order.includes(n) && tables[n]) { parents(n).forEach(visit); if (!order.includes(n)) order.push(n); } };
  for (const n of Object.keys(tables)) { if (!known.includes(n)) throw new Error('Unknown table ' + n); visit(n); }
  const sql = [...[...order].reverse().map(n => `DELETE FROM "${n}";`), // the migrations themselves may have put rows in
    ...order.flatMap(n => tables[n].map(r => `INSERT INTO "${n}"(${Object.keys(r).map(k => `"${k}"`).join(',')}) VALUES(${Object.values(r).map(quote).join(',')});`))];
  for (const s of sql) db.exec(s);
  for (const n of order) if (db.prepare(`SELECT count(*) n FROM "${n}"`).get().n !== counts[n]) throw new Error('Count differs: ' + n);
  if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Broken references');
  return { sql: sql.join('\n') + '\n', db };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [from, to] = process.argv.slice(2), data = JSON.parse(readFileSync(from, 'utf8'));
  writeFileSync(to, restore(data).sql, { mode: 0o600 }); console.log('ready', data.at, data.counts);
}
