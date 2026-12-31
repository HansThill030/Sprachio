// Keeps the pages readable without internet. Never touches /api/: answers with personal data are not stored here.
const CACHE = 'sprachio-80bc2d0bc20d';
const FILES = ['/', '/app/tema.js', '/app/main.js', '/app/nucleo.js', '/app/pecas.js', '/app/icones.js', '/app/rascunho.js', '/app/qr.js', '/app/acervo.js', '/app/privacidade.js', '/app/entrada.js', '/app/aluno.js', '/app/praticar.js', '/app/professor.js', '/app/conta.js', '/app/admin.js', '/app/tokens.css', '/app/pecas.css', '/app/telas.css', '/app/atkinson-hyperlegible-next.woff2', '/app/source-serif-4.woff2', '/assets/icon-192.png', '/assets/favicon.svg', '/assets/logo-claro.svg', '/assets/logo-escuro.svg', '/manifest.json'];
const SUMS = ['1d79c4513bf5f631be57895b0d7bb5a70c33e57b423fd12b97ffba9280ae7d5c', 'cf5c0671d0471c16e0b841a72ee89d979a46627e2122cb89358fa274a332a366', 'c8138bc8156fef5fa3ffdad1199f4ecf0bb237e1cdb65129b92d89cb08ecdd94', '250a866c22f921f4319da64dafeeb8b4d755c98cee4ffe36b0ec5cac02ac2a78', 'aa6ba2a2fbb522337f5a14f901d5364fd715cedf84c1146115ca3b482296643f', 'cee172ff695def033339c865cf4df536cf7ade3a998d5e9d91585199c433b569', '4374d9730f47d52cedd02aa6aebc62df6662a94a2a107eca86186381c1ead182', '21a86077a2f70ce3de6749b60c44686a9dc05c6fc8d110997eb2afab49191c53', '428b57581b13a32c74bc4f7134dfeb12569376b9ddd2e57762ddfe01131aef94', '28e6786c2fe7373298b7173a73dd126ee7181c3586e1fec269b8c31ca10a2fcd', 'f1a024fb6ac7924fcd1870d43567ef61ca639dd12c1c40d140310ce753fce392', '5c9fca8f77890599a7126c43b2a2fcd771656f66ba42ecec42fc9dd07330bb82', 'd54fdd87776210a44c1c936d848c688cee61d82059513c34a820852949b0826b', '3dda7acc441312e3e8cda3a11742c7efe5bf27585ec5f9c1e953fcec29d5d0b8', 'eb14e2f48f80f4fa1fcc4d0c5e4f7f6216aa653a24595af82eafee6b2ef08738', '3e94555e56fd5fcd86ab75afe9f68fa653fef8014f4ce86b6254b0a3f30c1e3d', 'b780ae3ae1bac136e443aced3849e1eeea8e9f71e656688e480a386c86c219b3', 'a8009581057215c0460be568f03b98596dc1434e94473dd90b66d362da6026be', '98ca1576df4eb9b6e015d07ed1223366f4847c831b0129a8e751de569b72e1c2', '02991fb75bdf330a0c83972923cfc655a258d5ada0e47ecab9c1000aa3232f58', '78db473066cdc9ac8e149be8e5081adfe4d894ce6602469bda18108a66defcb4', '51d12826930bdd80aec8d6f240e6cdcb6991eb87d7e1b8ee1bc6ea43a6edde8b', '5db3032744d645f59c84cee491ae7275768fcd067a4ff6da39c7ebc3af505e33', '01b72b23a3dd14e83b4603ee8092b10fed0aac5803ddcd96b35294c1dbadb9be', '853367fdbd156da2e43fec7fe740d157803db864fa54f78eb37248e438c0ba84', '9308add1e70fe563b095d4b988648a56577ccdc548b348b79fa223b33499f443']; // SHA-256 of each file of this version, in the same order; the build writes them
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
