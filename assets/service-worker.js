// Keeps the pages readable without internet. Never touches /api/: answers with personal data are not stored here.
const CACHE = 'sprachio-46c16bf11cb4';
const FILES = ['/', '/app/tema.js', '/app/main.js', '/app/nucleo.js', '/app/pecas.js', '/app/icones.js', '/app/rascunho.js', '/app/qr.js', '/app/acervo.js', '/app/privacidade.js', '/app/entrada.js', '/app/aluno.js', '/app/praticar.js', '/app/professor.js', '/app/conta.js', '/app/admin.js', '/app/tokens.css', '/app/pecas.css', '/app/telas.css', '/app/atkinson-hyperlegible-next.woff2', '/app/source-serif-4.woff2', '/assets/icon-192.png', '/manifest.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const inTime = (request, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); fetch(request).then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); no(e); }); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // Pages: the network first, so a new version arrives at once. A connection that hangs counts as none after six seconds.
  if (e.request.mode === 'navigate') return e.respondWith(inTime(e.request, 6000).catch(async x => { if (/^\/(login|convite|reset-password|auth-callback|email-verification|mfa|admin-access)/.test(u.pathname)) throw x; return await caches.match('/') || Promise.reject(x); }));
  if (u.pathname.startsWith('/app/') || u.pathname.startsWith('/assets/')) e.respondWith(caches.open(CACHE).then(async c => await c.match(u.pathname) || fetch(e.request)));
});
