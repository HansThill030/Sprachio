// Builds the Cloudflare site: the screens in web/app, the legal pages, and nothing of the Supabase pages in the root.
// Usage: node cloudflare/build.mjs   ->  cloudflare/dist   (SITE=production: the real site, without test notices)
// buildSite() has no Node dependency: the deploy helper runs the same function inside a Worker.
const WEB = 'cloudflare/web/app/';
const APP = ['tema.js', 'main.js', 'nucleo.js', 'pecas.js', 'icones.js', 'rascunho.js', 'qr.js', 'acervo.js', 'privacidade.js', 'entrada.js', 'aluno.js', 'praticar.js', 'professor.js', 'conta.js', 'admin.js',
  'tokens.css', 'pecas.css', 'telas.css', 'atkinson-hyperlegible-next.woff2', 'source-serif-4.woff2', 'OFL-atkinson.txt', 'OFL-source-serif.txt', 'LICENCA-phosphor.txt'];
// One page for every address. The doors (login, invitation, new password, Google) stay apart from the signed-in part.
const DOORS = ['login', 'convite', 'reset-password', 'auth-callback', 'email-verification', 'mfa'];
// Addresses of the pages before: bookmarks and old e-mails land on the start instead of an error.
const OLD = ['trainer-hub', 'professor', 'admin-access', 'trainer', 'aufgabe-turma', 'freie-korrektur', 'historico', 'minhas-turmas', 'vokabeln', 'datenschutz', 'nutzungsbedingungen'];
const IMAGES = ['icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon.svg', 'logo-claro.svg', 'logo-escuro.svg'];
export const SOURCES = ['cloudflare/web/favicon.ico', ...APP.map(f => WEB + f), WEB + 'index.html', 'cloudflare/web/service-worker.js', 'cloudflare/web/manifest.json', ...IMAGES.map(f => 'cloudflare/web/' + f)];

const FORBIDDEN = /supabase|\/rest\/v1|\/functions\/v1|sb_publishable|googletagmanager|fonts\.g(?:oogleapis|static)\.com|cdnjs|jsdelivr|unsafe-inline|innerHTML|insertAdjacentHTML|document\.write/;
const once = (text, from, to, path) => {
  if (text.split(from).length !== 2) throw new Error('Build edit no longer matches in ' + path + ': ' + from);
  return text.replace(from, () => to);
};
// The real site refuses to build until the owner has written who answers for the data (web/responsavel.txt, after legal review).
const TEST_WORDS = /ambiente de testes|homologação|dados fictícios|deste ambiente|texto de exemplo|revisão jurídica/i;
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const literal = s => JSON.stringify(s.trim());

const policy = turnstile => "default-src 'none'; script-src 'self'" + (turnstile ? ' https://challenges.cloudflare.com' : '') + "; style-src 'self'" +
  "; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-src " + (turnstile ? 'https://challenges.cloudflare.com' : "'none'") + "; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

// read(path) returns bytes. Result: Map of served path -> bytes, plus the _headers text.
export async function buildSite(read, live = false) {
  const decode = b => new TextDecoder().decode(b), encode = s => new TextEncoder().encode(s);
  const out = new Map(), policies = [];
  for (const f of APP) out.set('app/' + f, await read(WEB + f));
  for (const f of IMAGES) out.set('assets/' + f, await read('cloudflare/web/' + f));
  out.set('manifest.json', await read('cloudflare/web/manifest.json'));
  out.set('favicon.ico', await read('cloudflare/web/favicon.ico')); // browsers ask for it at this address by themselves
  if (live) {
    const p = 'app/privacidade.js', owner = await read('cloudflare/web/responsavel.txt').then(decode, () => { throw new Error('web/responsavel.txt is missing: who answers for the data, approved by the legal review'); });
    let t = decode(out.get(p));
    t = t.replace(/export const PENDENTE = .*;/, 'export const PENDENTE = null;').replace(/export const QUEM = .*;/, () => 'export const QUEM = ' + literal(owner) + ';').replace(/export const ONDE = .*;/, "export const ONDE = 'O banco e as cópias ficam na União Europeia.';");
    t = once(t, ' O contato de privacidade do site entra na revisão jurídica.', ' O contato de privacidade está no começo desta página.', p);
    out.set(p, encode(t));
  }
  let html = decode(await read(WEB + 'index.html'));
  if (live) html = once(html, '<meta name="robots" content="noindex, nofollow">\n', '', 'index.html');
  // Include the shell and its cache rules, since either can change without an asset changing.
  const worker = decode(await read('cloudflare/web/service-worker.js'));
  const digest = await crypto.subtle.digest('SHA-256', await new Blob([...out.values(), html, worker]).arrayBuffer());
  const version = hex(digest).slice(0, 12);
  for (const name of ['index', ...DOORS, ...OLD]) {
    out.set(name + '.html', encode(html));
    policies.push('/' + (name === 'index' ? '' : name) + '\n  Content-Security-Policy: ' + policy(name === 'login'));
  }
  const kept = JSON.parse(worker.match(/const FILES = (\[.*\]);/)[1].replaceAll("'", '"'));
  const sums = await Promise.all(kept.map(async f => hex(await crypto.subtle.digest('SHA-256', out.get(f === '/' ? 'index.html' : f.slice(1))))));
  out.set('service-worker.js', encode(once(once(worker, '__VERSION__', version, 'service-worker.js'), "'__SUMS__'", sums.map(s => "'" + s + "'").join(', '), 'service-worker.js')));
  if (live) for (const f of ['robots.txt', 'google82dfd5ccac07f907.html']) out.set(f, await read(f));
  else out.set('robots.txt', encode('User-agent: *\nDisallow: /\n'));
  for (const [path, bytes] of out) {
    if (/\.(png|ico|woff2|txt)$/.test(path)) continue;
    const text = decode(bytes), hit = text.match(FORBIDDEN);
    if (hit) throw new Error('Not allowed in ' + path + ': ' + hit[0]);
    const test = live && text.match(TEST_WORDS);
    if (test && !['app/entrada.js', 'app/admin.js'].includes(path)) throw new Error('Test notice on the real site in ' + path + ': ' + test[0]);
  }
  const headers = '/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: same-origin\n  Permissions-Policy: geolocation=(), microphone=(), camera=(self)\n  Strict-Transport-Security: max-age=31536000\n' + (live ? '' : '  X-Robots-Tag: noindex, nofollow\n') + policies.join('\n') + '\n';
  for (const line of headers.split('\n')) if (line.length > 2000) throw new Error('_headers line over 2000 characters');
  return { files: out, headers };
}

if (globalThis.process?.argv?.[1]?.endsWith('cloudflare/build.mjs')) {
  const { readFile, writeFile, mkdir, rm } = await import('node:fs/promises');
  const { dirname, join, resolve } = await import('node:path');
  const root = resolve(dirname(process.argv[1]), '..'), dist = join(root, 'cloudflare/dist');
  const { files, headers } = await buildSite(p => readFile(join(root, p)), process.env.SITE === 'production');
  await rm(dist, { recursive: true, force: true });
  files.set('_headers', headers);
  for (const [path, bytes] of files) {
    await mkdir(dirname(join(dist, path)), { recursive: true });
    await writeFile(join(dist, path), bytes);
  }
  console.log('Built ' + files.size + ' files in cloudflare/dist');
}
