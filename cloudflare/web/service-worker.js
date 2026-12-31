// Keeps the pages readable without internet. Never touches /api/: answers with personal data are not stored here.
const CACHE = 'sprachio-__VERSION__';
const FILES = ['/', '/app/tema.js', '/app/main.js', '/app/nucleo.js', '/app/pecas.js', '/app/icones.js', '/app/rascunho.js', '/app/qr.js', '/app/acervo.js', '/app/privacidade.js', '/app/entrada.js', '/app/aluno.js', '/app/praticar.js', '/app/professor.js', '/app/conta.js', '/app/admin.js', '/app/tokens.css', '/app/pecas.css', '/app/telas.css', '/app/atkinson-hyperlegible-next.woff2', '/app/source-serif-4.woff2', '/assets/icon-192.png', '/assets/favicon.svg', '/assets/logo-claro.svg', '/assets/logo-escuro.svg', '/manifest.json'];
const SUMS = ['__SUMS__']; // SHA-256 of each file of this version, in the same order; the build writes them
// A new version takes seconds to reach every place of the network. A file of the one before in this cache would stay until
// the next version, so the whole set is checked first. A set that does not match is dropped, and the next visit tries again.
self.addEventListener('install', e => e.waitUntil((async () => {
  const set = await Promise.all(FILES.map(async (f, n) => {
    const r = await fetch(new Request(f, { cache: 'reload' })), sum = r.ok && await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer());
    if (!sum || Array.from(new Uint8Array(sum), b => b.toString(16).padStart(2, '0')).join('') !== SUMS[n]) throw new Error('Not of this version: ' + f);
    return [f, r];
  }));
  const c = await caches.open(CACHE);
  await Promise.all(set.map(([f, r]) => c.put(f, r)));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys
  .filter(key => key !== CACHE && /^sprachio-[a-f0-9]{12}$/.test(key))
  .map(key => caches.delete(key)))).then(() => self.clients.claim())));
const portas = /^\/(login|convite|reset-password|auth-callback|email-verification|mfa|admin-access)(\.html)?\/?$/;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/api(?:\/|$)/.test(u.pathname) || portas.test(u.pathname)) return;
  // Pages: the network first, so a new version arrives at once. A connection that hangs counts as none after six seconds.
  if (e.request.mode === 'navigate') return e.respondWith(
    fetch(e.request, { signal: AbortSignal.timeout(6000) }).catch(async error => {
      const shell = await (await caches.open(CACHE)).match('/');
      if (!shell) throw error;
      return shell;
    })
  );
  if (!u.search && FILES.includes(u.pathname)) e.respondWith(caches.open(CACHE).then(async c => await c.match(u.pathname) || fetch(e.request)));
});
