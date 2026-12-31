// Local stand-ins: D1 on node:sqlite (real SQLite, not workerd) and a small HTTP server for the browser test.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const AUTH_SECRET = 'local-only-secret-'.repeat(3);

export function localD1() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON');
  for (const f of readdirSync(join(root, 'migrations')).sort()) db.exec(readFileSync(join(root, 'migrations', f), 'utf8'));
  let calls = 0; // what D1 would count as subrequests
  const make = (sql, args = []) => {
    const exec = () => {
      const s = db.prepare(sql);
      const before = db.prepare('SELECT total_changes() n').get().n;
      const results = s.all(...args).map(r => ({ ...r }));
      const wrote = db.prepare('SELECT total_changes() n').get().n - before;
      return { success: true, results, meta: { changes: wrote ? db.prepare('SELECT changes() n').get().n : 0, last_row_id: 0 } };
    };
    return { bind: (...a) => make(sql, a), exec, all: async () => (calls++, exec()), run: async () => (calls++, exec()), first: async () => (calls++, exec().results[0] ?? null) };
  };
  return {
    get calls() { return calls; },
    exec: async sql => db.exec(sql), // Better Auth recognises D1 by this method
    prepare: sql => make(sql),
    batch: async list => {
      calls++;
      db.exec('BEGIN IMMEDIATE');
      try { const out = list.map(s => s.exec()); db.exec('COMMIT'); return out; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    }
  };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.txt': 'text/plain', '.woff2': 'font/woff2', '.woff': 'font/woff' };
// Applies the generated _headers file, so the browser test runs under the shipped CSP.
function headerRules() {
  const rules = [];
  for (const line of readFileSync(join(root, 'dist/_headers'), 'utf8').split('\n')) {
    if (line.startsWith('/')) rules.push([line, []]);
    else if (line.trim()) { const i = line.indexOf(':'); rules.at(-1)[1].push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
  }
  return path => rules.filter(([p]) => p === '/*' || p === path).flatMap(([, h]) => h);
}
export function serve(app, env, port = 0) {
  const headersFor = headerRules(), site = {};
  const server = createServer(async (req, res) => {
    if (site.down === 'stalled') { // connected, but nothing arrives; the held connections end when the network is back
      const since = Date.now(), held = setInterval(() => { if (site.down !== 'stalled' || Date.now() - since > 25000) { clearInterval(held); req.destroy(); } }, 100);
      return;
    }
    if (site.down) return req.destroy(); // no connection at all
    const url = new URL(req.url, 'http://localhost:' + server.address().port);
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      try { for await (const x of req) chunks.push(x); } catch { return; } // the page left in the middle
      let r;
      try { r = await app.fetch(new Request(url, { method: req.method, headers: Object.entries(req.headers), body: chunks.length ? Buffer.concat(chunks) : undefined }), env, { waitUntil: p => p.catch(() => {}) }); } catch { return res.destroy(); } // a dropped connection
      res.writeHead(r.status, [...r.headers].flat());
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    let path = url.pathname === '/' ? '/index' : url.pathname;
    if (!extname(path)) path += '.html';
    const file = join(root, 'dist', path);
    if (path.includes('..') || path === '/_headers' || !existsSync(file)) { const r = await app.fetch(new Request(url, { method: req.method }), env, { waitUntil: p => p.catch(() => {}) }); res.writeHead(r.status, [...r.headers].flat()); return res.end(Buffer.from(await r.arrayBuffer())); } // as on Cloudflare: no file, so the Worker answers
    for (const [k, v] of headersFor(url.pathname)) if (k !== 'Strict-Transport-Security') res.setHeader(k, v);
    res.setHeader('Content-Type', TYPES[extname(path)] || 'application/octet-stream');
    res.end(site.old?.[url.pathname] ?? readFileSync(file)); // old: while a new version spreads, a place may still send a file of the one before
  });
  return new Promise(done => server.listen(port, '127.0.0.1', () => done(Object.assign(site, { origin: 'http://localhost:' + server.address().port, close: () => server.close() }))));
}
