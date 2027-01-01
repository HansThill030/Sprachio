// Keeps the pages readable without internet. Never touches /api/: answers with personal data are not stored here.
const CACHE = 'sprachio-fc1c67f35503';
const FILES = ['/', '/app/tema.js', '/app/main.js', '/app/nucleo.js', '/app/pecas.js', '/app/icones.js', '/app/rascunho.js', '/app/qr.js', '/app/acervo.js', '/app/privacidade.js', '/app/entrada.js', '/app/aluno.js', '/app/praticar.js', '/app/professor.js', '/app/conta.js', '/app/admin.js', '/app/tokens.css', '/app/pecas.css', '/app/telas.css', '/app/atkinson-hyperlegible-next.woff2', '/app/source-serif-4.woff2', '/assets/icon-192.png', '/assets/favicon.svg', '/assets/logo-claro.svg', '/assets/logo-escuro.svg', '/manifest.json'];
const SUMS = ['1d79c4513bf5f631be57895b0d7bb5a70c33e57b423fd12b97ffba9280ae7d5c', 'cf5c0671d0471c16e0b841a72ee89d979a46627e2122cb89358fa274a332a366', 'c4f129f8813cb4c8190e4917fa62535212cb73576ef1b386671476e1ef7caaf1', 'b9fe1f758814d42871b0f8d07c4d2365dc5542717611f3d90ae26f6eff8fd1fc', 'aa6ba2a2fbb522337f5a14f901d5364fd715cedf84c1146115ca3b482296643f', 'cee172ff695def033339c865cf4df536cf7ade3a998d5e9d91585199c433b569', '4e4c97ca10062418f3973570217662d0d10f28e2ceba3671db8ef906b6937308', '21a86077a2f70ce3de6749b60c44686a9dc05c6fc8d110997eb2afab49191c53', '428b57581b13a32c74bc4f7134dfeb12569376b9ddd2e57762ddfe01131aef94', '28e6786c2fe7373298b7173a73dd126ee7181c3586e1fec269b8c31ca10a2fcd', '17fde542ae00fbe1813cbbb7395ca900b7d467260c22c439879894cf61b1fd65', 'f3e664220479d532cbc3da0bbddc531a26a2dd4c862fe66dedf25320b149072f', 'f1676e130214c43ec3553f864c78d7a8137f7b225d3d2469a91d6dc332e7151c', 'c5d749ea9df7031600a40211740ab824f9de9dc2d168592ec0d0998cf29931f8', '57e5d14cfa1ac1139f4f91808c67652df01519e562cf8b2c149bc3ca44eb64d0', '86079cbafb0adb2f4343998d3b90576f035a112738cb972bf3d5a9f550027081', 'b780ae3ae1bac136e443aced3849e1eeea8e9f71e656688e480a386c86c219b3', 'a8009581057215c0460be568f03b98596dc1434e94473dd90b66d362da6026be', 'ef67334d14ffcdd2ac63925ec696e08095075af7608496b926473f2f22b65296', '02991fb75bdf330a0c83972923cfc655a258d5ada0e47ecab9c1000aa3232f58', '78db473066cdc9ac8e149be8e5081adfe4d894ce6602469bda18108a66defcb4', '51d12826930bdd80aec8d6f240e6cdcb6991eb87d7e1b8ee1bc6ea43a6edde8b', '5db3032744d645f59c84cee491ae7275768fcd067a4ff6da39c7ebc3af505e33', '01b72b23a3dd14e83b4603ee8092b10fed0aac5803ddcd96b35294c1dbadb9be', '853367fdbd156da2e43fec7fe740d157803db864fa54f78eb37248e438c0ba84', '9308add1e70fe563b095d4b988648a56577ccdc548b348b79fa223b33499f443']; // SHA-256 of each file of this version, in the same order; the build writes them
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
