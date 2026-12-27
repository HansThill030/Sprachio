const CACHE_NAME = 'sprach-cloudflare-v3';
const SHELL_FILES = [
  '/',
  '/trainer-hub',
  '/trainer',
  '/aufgabe-turma',
  '/login',
  '/historico',
  '/vokabeln',
  '/freie-korrektur',
  '/professor',
  '/minhas-turmas',
  '/assets/mark.png',
  '/datenschutz',
  '/nutzungsbedingungen',
  '/css/styles.css',
  '/js/app.js',
  '/js/config.js',
  '/js/theme.js',
  '/js/cf-client.js',
  '/js/auth-flow.js',
  '/assets/fonts/inter.woff2',
  '/assets/fonts/space-grotesk.woff2',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
];

let stalledUntil = 0;
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_FILES)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first para tudo que envolve API (Supabase, Gemini) — nunca cachear dados dinâmicos.
// Cache-first apenas para o "shell" estático (HTML/CSS/JS/ícones).
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // não intercepta chamadas externas (Supabase etc.)
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  if (['/reset-password', '/auth-callback'].includes(url.pathname)) return; // links with a token never reach the cache

  // HTML/JS precisam sempre tentar a versão atual do servidor primeiro.
  // Caso contrário, uma versão antiga do app.js pode continuar sendo usada
  // mesmo depois de um deploy e quebrar o fluxo de entregas.
  const isAppCode =
    event.request.destination === 'document' ||
    event.request.destination === 'script' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js');

  // Pages are stored by path only: a query or fragment can hold personal data.
  const key = event.request.destination === 'document' ? url.origin + url.pathname : event.request;
  // On a stalled connection the stored page opens after six seconds instead of never, and its scripts at once.
  const stored = () => caches.match(key);
  const slow = (network) => Promise.race([
    network.then((r) => { stalledUntil = 0; return r; }),
    new Promise((r) => setTimeout(r, Date.now() < stalledUntil ? 0 : 6000)).then(stored).then((c) => { if (c) stalledUntil = Date.now() + 15000; return c || network; }),
  ]);
  event.respondWith(
    (isAppCode
      ? slow(fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(key, clone));
          }
          return networkResponse;
        })).catch(stored)
      : caches.match(event.request).then((cached) => {
          const fetchPromise = fetch(event.request)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.ok) {
                const clone = networkResponse.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(key, clone));
              }
              return networkResponse;
            })
            .catch(() => cached);
          return cached || fetchPromise;
        })
    )
  );
});
