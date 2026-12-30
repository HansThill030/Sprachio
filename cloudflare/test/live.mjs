// The real site: refuses to build without the approved owner text, and then carries no test notice.
import assert from 'node:assert';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { buildSite } from '../build.mjs';
const root = new URL('../../', import.meta.url), read = p => readFile(new URL(p, root)), none = 'cloudflare/web/responsavel.txt';
await assert.rejects(buildSite(p => p === none ? Promise.reject(new Error('gone')) : read(p), true), /responsavel/);
const { files, headers } = await buildSite(async p => p === none ? Buffer.from('Escola Inventada, contato@example.test') : read(p), true);
const text = n => new TextDecoder().decode(files.get(n));
assert(text('app/privacidade.js').includes('Escola Inventada') && text('app/privacidade.js').includes('União Europeia'));
assert(!/noindex/.test(headers) && /Allow: \//.test(text('robots.txt')));
assert(/noindex/.test((await buildSite(read)).headers) && /Disallow: \//.test(new TextDecoder().decode((await buildSite(read)).files.get('robots.txt'))));
const shell = 'cloudflare/web/app/index.html', worker = 'cloudflare/web/service-worker.js';
const cacheVersion = build => new TextDecoder().decode(build.files.get('service-worker.js')).match(/sprachio-[a-f0-9]{12}/)[0];
const original = cacheVersion(await buildSite(read));
for (const path of [shell, worker]) {
  const changed = await buildSite(async p => p === path ? Buffer.concat([await read(p), Buffer.from('\n')]) : read(p));
  assert.notEqual(cacheVersion(changed), original, `${path} must change the offline cache version`);
}
const listeners = new Map(), erased = [], origin = 'https://sprach.test';
const offlineShell = new Response('offline shell');
runInNewContext(text('service-worker.js'), {
  URL, AbortSignal, location: { origin },
  fetch: async () => { throw new Error('offline'); },
  self: { addEventListener: (name, fn) => listeners.set(name, fn), clients: { claim() {} } },
  caches: {
    keys: async () => ['sprachio-000000000000', cacheVersion({ files }), 'another-cache'],
    delete: name => erased.push(name),
    open: async () => ({ match: path => path === '/' ? offlineShell : undefined })
  }
});
let ativo;
listeners.get('activate')({ waitUntil: p => { ativo = p; } });
await ativo;
assert.deepStrictEqual(erased, ['sprachio-000000000000']);
function navigate(path) {
  let response;
  listeners.get('fetch')({ request: { url: origin + path, method: 'GET', mode: 'navigate' }, respondWith: p => { response = p; } });
  return response;
}
assert.strictEqual(await navigate('/trainer'), offlineShell);
for (const path of ['/email-verification', '/mfa.html', '/reset-password?token=sample', '/api', '/api/v1/auth/session']) assert.strictEqual(navigate(path), undefined);
console.log('PASS real site build');
