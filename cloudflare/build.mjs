// Builds the Cloudflare site from the shared pages without editing them, so the Supabase deploy stays as it is.
// Usage: node cloudflare/build.mjs   ->  cloudflare/dist   (SITE=production: the real site, without test notices)
// buildSite() has no Node dependency: the deploy helper runs the same function inside a Worker.
const PAGES = ['index', 'login', 'auth-callback', 'reset-password', 'admin-access', 'trainer-hub', 'trainer', 'aufgabe-turma', 'freie-korrektur', 'historico', 'minhas-turmas', 'professor', 'vokabeln', 'datenschutz', 'nutzungsbedingungen'];
const SCRIPTS = ['access-control', 'app', 'aufgabe-turma', 'auth-flow', 'privacy-settings', 'school-review', 'school-rubric', 'teacher-correction', 'teacher-correction-v2', 'theme'];
export const SOURCES = [...PAGES.map(p => p + '.html'), ...SCRIPTS.map(s => 'js/' + s + '.js'), 'css/styles.css', 'service-worker.js', 'manifest.json', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/mark.png'];

const FORBIDDEN = /supabase\.co|@supabase\/|\/rest\/v1|\/functions\/v1|sb_publishable|googletagmanager|fonts\.g(?:oogleapis|static)\.com|cdnjs|jsdelivr|omgsadypqptedpuokgkh|tgtcqzpmvqdtyacoactx/;
const CONFIG = '// Cloudflare build: every call goes to this origin. The key names are the ones the shared pages read.\n' +
  'window.SCHREIBTRAINER_CONFIG = { SUPABASE_URL: location.origin, SUPABASE_ANON_KEY: "same-origin", SPRACH_ACCESS_V2: true };\n';

// Each edit must match, so a change in the shared source breaks the build instead of silently shipping.
const once = (text, from, to, path) => {
  if (!text.includes(from)) throw new Error('Build edit no longer matches in ' + path + ': ' + from);
  return text.split(from).join(to);
};
const PRACTICE_BLOCK = /if\(window\.SCHREIBTRAINER_CONFIG\?\.SPRACH_ACCESS_V2===true\)throw new Error\('IA de prática[^']*'\);/g;

// The real site refuses to build until the owner has written who answers for the data (web/responsavel.html, after legal review).
const TEST_WORDS = /ambiente de testes|homologação|dados fictícios|deste ambiente/i;
const LIVE = {
  'admin-access.html': ['Ambiente de homologação. Confirme', 'Confirme'],
  'js/privacy-settings.js': ['Ambiente de testes: use apenas dados fictícios. Com', 'Com'],
  'js/cf-client.js': [' ainda não estão disponíveis neste ambiente de testes.', ' não estão disponíveis agora.']
};

function transform(path, text) {
  let t = text
    .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\/\+esm/g, '/js/cf-client.js')
    .replace(/\/rest\/v1\//g, '/api/v1/')
    .replace(/\/functions\/v1\/gemini-proxy-v2/g, '/api/v1/ai')
    .replace(/\/functions\/v1\/gemini-proxy/g, '/api/v1/practice')
    .replace(PRACTICE_BLOCK, '') // practice AI is a fixed mock here, so nothing reaches a provider
    .replace(/<script src="js\/consent\.js"><\/script>\s*/g, ''); // no analytics in this environment
  if (path.endsWith('.html')) t = t.replace(/<link[^>]*https:\/\/fonts\.g(?:oogleapis|static)\.com[^>]*>/g, '').replace(/<noscript>\s*<\/noscript>/g, '');
  if (path === 'css/styles.css') t = FACES + t;
  if (path === 'login.html') t = once(t, '</head>', '<style>html:not(.has-google) #btnGoogle,html:not(.has-google) .divider{display:none!important}</style></head>', path);
  if (path === 'historico.html') t = once(t, 'guardados no Supabase', 'guardados na Cloudflare', path);
  if (path === 'admin-access.html') t = once(t, '</section></main>', '</section><div id="adminTools"></div></main><script type="module" src="/js/admin-tools.js"></script>', path);
  if (path === 'nutzungsbedingungen.html') t = once(t, '(Google Gemini)', '(Gemma 4 über Cloudflare Workers AI)', path);
  if (path === 'js/privacy-settings.js') {
    t = once(t, "Ambiente de testes: use apenas dados fictícios. A escolha abaixo controla recursos de IA neste ambiente; não substitui autorizações legais ou escolares. Você pode revogá-la a qualquer momento.",
      'Ambiente de testes: use apenas dados fictícios. Com a permissão ligada, seu texto ou foto é enviado ao Workers AI, da Cloudflare, para gerar a resposta. E-mails, links e telefones são retirados do texto antes; fotos vão inteiras, então não fotografe nomes. A Cloudflare declara não guardar nem treinar modelos com esse conteúdo. A IA pode errar. Isto não substitui autorizações legais ou escolares, e você pode desligar quando quiser.', path);
    t = once(t, "button('Solicitar cópia dos dados',()=>{if(confirm('Registrar pedido de acesso aos seus dados? A entrega depende de verificação pelo responsável.'))execute('export');});",
      "button('Baixar meus dados',async()=>{const r=await fetch('/api/v1/export',{cache:'no-store'});if(!r.ok){status.textContent='Não foi possível baixar os dados. Tente novamente.';return;}const a=el('a');a.href=URL.createObjectURL(await r.blob());a.download='meus-dados-sprachio.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);});", path);
  }
  if (path === 'professor.html') {
    t = once(t, '<div class="section-label">Alunos (', '<div id="classAccess" style="margin-bottom:24px;"></div>\n\n    <div class="section-label">Alunos (', path);
    t = once(t, "      t._count = Array.isArray(membros) ? membros.length : 0;\n", "      t._count = Array.isArray(membros) ? membros.length : 0;\n      const asked = await sbFetch('rpc/sprach_class_requests', { method: 'POST', body: JSON.stringify({ p_turma: t.id }) }).catch(() => null); t._pedidos = asked?.ok ? (await asked.json()).length : 0;\n", path);
    t = once(t, "' atividades</span></div>", "' atividades</span>'+(t._pedidos?'<strong>'+t._pedidos+(t._pedidos>1?' pedidos':' pedido')+' para entrar</strong>':'')+'</div>", path);
    t = once(t, 'Os alunos entrarão usando o código gerado.', 'Os alunos pedem entrada com o código. Você aceita cada um.', path);
    t = once(t, "  $('btnVoltar').addEventListener('click', renderHome);", "  if (turmaAtual.professor_id === session?.user?.id) classTools(turmaAtual, sbFetch, abrirTurma);\n  $('btnVoltar').addEventListener('click', renderHome);", path);
    t = once(t, '</head>', '<script src="/js/class-tools.js"></script></head>', path);
    // The shared page reads a data attribute that does not exist, so its delete button never worked.
    t = once(t, "await sbFetch(\x60aufgabas_turma?id=eq.$" + "{btn.dataset.delAtividade}\x60, { method:'DELETE' });",
      "const r=await sbFetch('aufgabas_turma?id=eq.'+encodeURIComponent(btn.dataset.delAufgabe),{method:'DELETE'});if(!r.ok){alert('Atividade não excluída. Atividades com entregas são mantidas.');return;}", path);
  }
  if (path === 'service-worker.js') {
    t = once(t, "const CACHE_NAME = 'sprachio-v6';", "const CACHE_NAME = 'sprach-cloudflare-v3';", path);
    t = once(t, "  '/js/consent.js',\n", "  '/js/cf-client.js',\n  '/js/auth-flow.js',\n  '/assets/fonts/inter.woff2',\n  '/assets/fonts/space-grotesk.woff2',\n", path);
    t = once(t, "if (event.request.method !== 'GET') return;", "if (event.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;", path);
  }
  return t;
}

async function csp(html, turnstile) {
  const hashes = new Set();
  const add = async code => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
    hashes.add("'sha256-" + btoa(String.fromCharCode(...new Uint8Array(digest))) + "'");
  };
  for (const m of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) await add(m[1]);
  let handlers = false;
  for (const m of html.matchAll(/\son[a-z]+="([^"]*)"/g)) { handlers = true; await add(m[1]); }
  return "default-src 'self'; script-src 'self'" + (turnstile ? ' https://challenges.cloudflare.com' : '') + (handlers ? " 'unsafe-hashes'" : '') + [...hashes].map(h => ' ' + h).join('') +
    "; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-src " + (turnstile ? 'https://challenges.cloudflare.com' : "'none'") + "; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
}

// read(path) returns bytes. Result: Map of served path -> bytes, plus the _headers text.
// Both families under the SIL Open Font License; the licence texts ship next to the files.
const FONTS = ['inter.woff2', 'inter-OFL.txt', 'space-grotesk.woff2', 'space-grotesk-OFL.txt'];
const FACES = `@font-face{font-family:'Inter';src:url(/assets/fonts/inter.woff2) format('woff2');font-weight:400 700;font-display:swap;}
@font-face{font-family:'Space Grotesk';src:url(/assets/fonts/space-grotesk.woff2) format('woff2');font-weight:500 700;font-display:swap;}
`;

export async function buildSite(read, live = false) {
  const decode = b => new TextDecoder().decode(b), encode = s => new TextEncoder().encode(s);
  const out = new Map(), policies = [];
  const page = async (name, html) => {
    out.set(name + '.html', encode(html));
    policies.push('/' + (name === 'index' ? '' : name) + '\n  Content-Security-Policy: ' + await csp(html, name === 'login'));
  };
  for (const path of SOURCES) {
    const bytes = await read(path);
    if (path.endsWith('.png')) { out.set(path, bytes); continue; }
    let text = transform(path, decode(bytes));
    if (live && LIVE[path]) text = once(text, ...LIVE[path], path);
    if (path === 'datenschutz.html') { // the shared page describes Supabase, Gemini, Vercel and Analytics
      const start = text.indexOf('<div class="legal-disclaimer">'), end = text.indexOf('<div style="margin-top:40px;">');
      if (start < 0 || end < start) throw new Error('Privacy page layout changed');
      let privacy = decode(await read('cloudflare/web/privacy.html'));
      if (live) {
        const owner = await read('cloudflare/web/responsavel.html').then(decode, () => { throw new Error('web/responsavel.html is missing: who answers for the data, approved by the legal review'); });
        privacy = privacy.slice(privacy.indexOf('<div class="legal-content">'));
        privacy = once(privacy, '<p>O operador do Sprachio. Nome, endereço e contato do responsável ainda serão incluídos na revisão jurídica.</p>', owner, path);
        privacy = once(privacy, 'O banco deste ambiente fica na América do Norte.', 'O banco e as cópias ficam na União Europeia.', path);
        privacy = once(privacy, ' nem Gemini neste ambiente.', ' nem Gemini.', path);
        privacy = once(privacy, ', quando ligada, a verificação', ' a verificação', path);
        privacy = once(privacy, 'Resend, quando ligado: envia', 'Resend: envia', path);
      }
      text = once(text.slice(0, start) + privacy + text.slice(end), 'Datenschutzerklärung</h2>', 'Privacidade</h2>', path);
    }
    if (path.endsWith('.html')) await page(path.slice(0, -5), text);
    else out.set(path, encode(text));
  }
  out.set('js/config.js', encode(CONFIG));
  const client = decode(await read('cloudflare/web/cf-client.js'));
  out.set('js/cf-client.js', encode(live ? once(client, ...LIVE['js/cf-client.js'], 'js/cf-client.js') : client));
  for (const f of FONTS) out.set('assets/fonts/' + f, await read('cloudflare/web/fonts/' + f));
  out.set('js/class-tools.js', await read('cloudflare/web/class-tools.js'));
  out.set('js/admin-tools.js', await read('cloudflare/web/admin-tools.js'));
  const factor = decode(await read('cloudflare/web/second-factor.html'));
  await page('email-verification', factor); // auth-flow.js sends staff here after login
  await page('mfa', factor);
  if (live) for (const f of ['robots.txt', 'sitemap.xml', 'llms.txt', 'google82dfd5ccac07f907.html']) out.set(f, await read(f));
  else out.set('robots.txt', encode('User-agent: *\nDisallow: /\n'));
  for (const [path, bytes] of out) {
    if (/\.(png|woff2|txt)$/.test(path)) continue;
    const hit = decode(bytes).match(FORBIDDEN);
    if (hit) throw new Error('Old backend reference in ' + path + ': ' + hit[0]);
    const test = live && decode(bytes).match(TEST_WORDS);
    if (test) throw new Error('Test notice on the real site in ' + path + ': ' + test[0]);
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
