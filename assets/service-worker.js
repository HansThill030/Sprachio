// Keeps the pages readable without internet. Never touches /api/: answers with personal data are not stored here.
const CACHE = 'sprachio-f88261c8b20a';
const FILES = ['/', '/app/tema.js', '/app/main.js', '/app/nucleo.js', '/app/pecas.js', '/app/icones.js', '/app/rascunho.js', '/app/qr.js', '/app/acervo.js', '/app/privacidade.js', '/app/entrada.js', '/app/aluno.js', '/app/praticar.js', '/app/professor.js', '/app/conta.js', '/app/admin.js', '/app/tokens.css', '/app/pecas.css', '/app/telas.css', '/app/atkinson-hyperlegible-next.woff2', '/app/source-serif-4.woff2', '/assets/icon-192.png', '/assets/favicon.svg', '/assets/logo-claro.svg', '/assets/logo-escuro.svg', '/manifest.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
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
