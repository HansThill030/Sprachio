// Browser test on Chromium against the local server:  npm run test:browser (in cloudflare/)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import app from '../src/worker.mjs';
import { totpCode, unbase32, iso } from '../src/auth.mjs';
import { localD1, serve, AUTH_SECRET } from './local.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = new URL('../.local/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
const write = process.stdout.write.bind(process.stdout);
console.log = () => {};
const DB = localD1(), mails = [];
const { origin, close } = await serve(app, { DB, AUTH_SECRET, AI_PROVIDER: 'mock', MAIL_FROM: 't@example.test', EMAIL: { send: async m => { mails.push(m); } } });
const link = to => mails.filter(m => m.to === to).pop().text.match(/http\S+/)[0];
const PASS = 'Teste-local-123', problems = [], results = [];
const browser = await chromium.launch();
const check = (name, pass) => { results.push(!!pass); write((pass ? 'PASS ' : 'FAIL ') + name + '\n'); };

async function device(options = {}) {
  const context = await browser.newContext({ serviceWorkers: 'allow', ...options });
  await context.route(u => u.origin !== origin, r => r.abort());
  await context.route('**/chart.umd.min.js', r => r.fulfill({ contentType: 'text/javascript', body: 'window.Chart=class{destroy(){}}' }));
  const page = await context.newPage();
  page.on('request', r => { const u = new URL(r.url()); if (u.origin !== origin && !['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com'].includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) problems.push('external ' + r.url()); });
  page.on('console', m => { if (/Content Security Policy|Refused to/.test(m.text())) problems.push('csp ' + m.text().slice(0, 160)); });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) problems.push('console ' + m.text().slice(0, 200)); });
  // stopProtectedPage() throws this on purpose after a redirect.
  page.on('pageerror', e => /^Sessão encerrada/.test(e.message) || problems.push('error ' + page.url() + ' ' + e.message));
  page.on('dialog', d => { if (d.message() === 'XSS') problems.push('xss'); d.accept(); });
  return page;
}
async function register(page, email, name) {
  await page.goto(origin + '/login');
  await page.click('#btnChooseRegister');
  await page.fill('#inputName', name); await page.fill('#inputEmail', email); await page.fill('#inputPassword', PASS);
  await page.click('#btnSubmit');
  await page.waitForFunction(() => /Conta solicitada/.test(document.querySelector('#authMsg').textContent));
  await page.goto(link(email));
  await page.waitForURL('**/trainer-hub');
}

async function factor(page) {
  await page.goto(origin + '/professor');
  await page.waitForURL('**/email-verification');
  await page.waitForSelector('#enroll:not([hidden])');
  await page.fill('#code', await totpCode(unbase32(await page.textContent('#secret')), Math.floor(Date.now() / 30000)));
  await page.click('#verify');
  await page.waitForURL('**/professor');
}

try {
  const S = await device({ viewport: { width: 390, height: 844 } }), T = await device();
  await S.addInitScript(() => localStorage.setItem('sprachio_onboarding_visto', '1'));
  await T.addInitScript(() => localStorage.setItem('sprachio_onboarding_visto', '1'));
  await register(S, 'aluna@example.test', 'Aluna Teste');
  check('sign-up and mail link land on the hub', S.url().endsWith('/trainer-hub'));
  check('no session token readable by scripts', await S.evaluate(() => !document.cookie && !Object.keys(localStorage).some(k => /token|sb-/.test(k))));
  await register(T, 'prof@example.test', 'Prof Teste');
  await DB.prepare("UPDATE perfis SET role='teacher' WHERE nome='Prof Teste'").run();

  await factor(T);
  check('teacher passes the second factor and reaches the teacher area', true);
  await T.waitForSelector('#navCreate');
  await T.click('#navCreate'); await T.fill('#inputNomeTurma', 'Turma <img src=x onerror=alert("XSS")>'); await T.click('#btnCriarTurma');
  await T.waitForSelector('.class-card'); await T.click('.class-card');
  const code = (await T.textContent('#codigoBox')).slice(0, 6);
  check('class is created with a six character code', /^[A-Z0-9]{6}$/.test(code));
  const post = async t => { await T.fill('#aufgabeTurmaInput', t); await T.click('#btnPostarAtividade'); await T.waitForFunction(x => document.querySelector('#aufgabenList')?.textContent.includes(x), t); };
  await post('Aufgabe Eins'); await post('Aufgabe Zwei');
  await T.locator('.aufgaben-list-item', { hasText: 'Aufgabe Zwei' }).locator('[data-del-aufgabe]').click();
  await T.waitForFunction(() => document.querySelector('#aufgabenList') && !document.querySelector('#aufgabenList').textContent.includes('Aufgabe Zwei'));
  check('tasks are posted and an unanswered one is deleted', true);

  await S.reload();
  await S.waitForSelector('#inputCodigoTurma', { state: 'attached' });
  await S.evaluate(() => document.getElementById('inputCodigoTurma').scrollIntoView());
  await S.fill('#inputCodigoTurma', code); await S.click('#btnEntrarTurma');
  await S.waitForSelector('a[href^="/aufgabe-turma"]');
  await S.screenshot({ path: shots + 'hub-mobile.png' });
  check('hub fits a phone width', await S.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await S.click('a[href^="/aufgabe-turma"]');
  await S.waitForSelector('#page-schreiben.active');
  await S.fill('#textInput', 'Mein Text <img src=x onerror=alert("XSS")>');
  await S.context().route('**/api/v1/entregas_turma', x => x.abort());
  await S.click('#btnSenden');
  await S.waitForTimeout(1200);
  check('lost connection keeps the text and claims nothing', !(await S.locator('#entregaEnviada').isVisible()) && (await S.inputValue('#textInput')).startsWith('Mein Text'));
  await S.context().unroute('**/api/v1/entregas_turma');
  if (!await S.locator('#btnSenden').isEnabled()) await S.reload();
  if (!(await S.inputValue('#textInput')).startsWith('Mein Text')) await S.fill('#textInput', 'Mein Text <img src=x onerror=alert("XSS")>');
  await S.click('#btnSenden');
  await S.waitForSelector('#entregaEnviada', { state: 'visible' });
  check('student delivers the class task', true);

  await T.goto(origin + '/professor'); await T.waitForSelector('.class-card');
  check('teacher overview counts one student, task and delivery', (await T.locator('.teacher-kpi .v').allTextContents()).join() === '1,1,1,1');
  await T.click('.class-card'); await T.click('[data-toggle-feedback]');
  await T.getByRole('button', { name: 'Iniciar correção manual' }).click();
  await T.getByRole('button', { name: 'Salvar rascunho' }).waitFor();
  const panel = T.locator('[id^="feedback-entrega-"]');
  for (const area of await panel.locator('textarea').all()) await area.fill('Bom trabalho');
  for (const s of await panel.locator('select').all()) await s.selectOption({ index: 2 });
  await T.getByRole('button', { name: 'Salvar rascunho' }).click();
  await T.getByRole('button', { name: 'Aprovar versão' }).click();
  await T.getByRole('button', { name: 'Publicar ao aluno' }).waitFor();
  await S.goto(origin + '/trainer-hub'); await S.waitForSelector('.class-assignment');
  check('approved review is still hidden from the student', !(await S.textContent('#classAssignmentsList')).includes('Ver feedback'));
  await T.getByRole('button', { name: 'Publicar ao aluno' }).click();
  await T.waitForFunction(() => /publicado/.test(document.querySelector('[data-correction-state]').textContent));
  await S.reload(); await S.waitForSelector('#classAssignmentsList details');
  check('published feedback reaches the student', (await S.textContent('#classAssignmentsList')).includes('Bom trabalho'));

  await S.waitForSelector('#privacySettings input[type=checkbox]');
  await S.locator('#privacySettings input[type=checkbox]').first().check();
  await S.getByRole('button', { name: 'Salvar preferências' }).click();
  await S.waitForFunction(() => /carregadas/.test(document.querySelector('#privacySettings').textContent));
  await S.goto(origin + '/trainer'); await S.waitForSelector('#niveauRow button');
  for (const [level, label] of [['IVA 2', 'A2'], ['DSD I', 'B1'], ['DSD II', 'C1']]) {
    await S.goto(origin + '/trainer'); await S.waitForSelector('#niveauRow button');
    await S.locator('#niveauRow button').getByText(level, { exact: true }).click();
    await S.click('#btnToAtividade');
    await S.waitForSelector('#btnToSchreiben:not([disabled])'); await S.click('#btnToSchreiben');
    await S.fill('#textInput', 'Das ist mein Text.'); await S.click('#btnSenden');
    await S.waitForSelector('#practiceSaveStatus');
    await S.waitForFunction(() => /salvo no histórico/.test(document.querySelector('#practiceSaveStatus').textContent));
    check('practice ' + label + ': generate, write, mock correction, saved', true);
  }
  for (const photo of [false, true]) {
    await S.goto(origin + '/freie-korrektur'); await S.waitForSelector('#aufgabenstellung');
    await S.fill('#aufgabenstellung', 'Schreibe eine E-Mail.');
    await S.click('.mode-tab[data-mode=' + (photo ? 'foto' : 'text') + ']');
    if (photo) await S.setInputFiles('#fileInput', { name: 'blatt.png', mimeType: 'image/png', buffer: readFileSync(new URL('../../assets/icon-192.png', import.meta.url)) });
    else await S.fill('#textoDigitado', 'Das ist mein freier Text.');
    await S.waitForSelector('#btnKorrigieren:not([disabled])'); await S.click('#btnKorrigieren');
    await S.waitForSelector('#feedback', { state: 'visible' });
    await S.waitForFunction(() => /salvo no histórico/.test(document.body.textContent));
    check('free correction by ' + (photo ? 'photo' : 'text') + ' is answered and saved', true);
  }
  await S.goto(origin + '/historico'); await S.waitForSelector('.hist-card');
  check('history lists the five exercises', await S.locator('.hist-card').count() === 5);
  await DB.prepare("UPDATE vocabulario SET proxima_revisao='2026-01-01'").run();
  await S.goto(origin + '/vokabeln'); await S.waitForSelector('#cardReview'); await S.evaluate(() => { window.dueBefore = document.querySelector('#statFaellig').textContent; }); await S.click('#cardReview'); await S.click('[data-r=leicht]');
  await S.waitForFunction(() => /^\d+$/.test(document.querySelector('#statFaellig').textContent) && document.querySelector('#statFaellig').textContent !== window.dueBefore);
  check('vocabulary review is saved', true);
  await S.goto(origin + '/minhas-turmas'); await S.waitForSelector('.turma-card');
  await S.goto(origin + '/freie-korrektur'); await S.waitForSelector('#turmaAufgabenList .turma-aufgabe-item');
  check('classes and free correction open by direct address', true);
  await S.goBack(); await S.waitForSelector('.turma-card');
  check('back button keeps the session', true);
  await S.waitForTimeout(500);
  const cached = await S.evaluate(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname)))).flat());
  check('service worker caches no API answer', cached.length > 0 && !cached.some(p => p.startsWith('/api/')));

  const M = await device();
  await M.addInitScript(() => localStorage.setItem('sprachio_onboarding_visto', '1'));
  await register(M, 'admin@example.test', 'Admin Teste');
  await DB.prepare("UPDATE perfis SET role='admin' WHERE nome='Admin Teste'").run();
  await factor(M);
  await M.goto(origin + '/admin-access'); await M.waitForSelector('#findUser');
  await M.fill('#findUser', 'aluna@'); await M.getByRole('button', { name: 'Buscar' }).click();
  await M.getByText('1 conta(s)').waitFor();
  check('admin finds an account', true);
  await M.fill('#inviteName', 'Convidado'); await M.fill('#inviteEmail', 'convidado@example.test');
  await M.getByRole('button', { name: 'Criar convite' }).click();
  await M.getByText('Convite enviado por e-mail.').waitFor();
  const G = await device();
  await G.addInitScript(() => localStorage.setItem('sprachio_onboarding_visto', '1'));
  await G.goto(link('convidado@example.test')); await G.waitForSelector('#formWrap', { state: 'visible' });
  await G.fill('#inputNovaSenha', PASS); await G.click('#btnSalvar'); await G.waitForURL('**/login');
  await G.click('#btnChooseLogin'); await G.fill('#inputEmail', 'convidado@example.test'); await G.fill('#inputPassword', PASS); await G.click('#btnSubmit');
  await G.waitForURL('**/trainer-hub');
  check('invited person sets a password and enters', true);
  const [file] = await Promise.all([G.waitForEvent('download'), G.getByRole('button', { name: 'Baixar meus dados' }).click()]);
  check('person downloads own data', JSON.parse(readFileSync(await file.path(), 'utf8')).conta.email === 'convidado@example.test');
  await G.getByRole('button', { name: 'Solicitar exclusão' }).click();
  await G.getByText(/Exclusão · Pendente/).waitFor({ state: 'attached' });
  await M.getByRole('button', { name: 'Atualizar lista' }).first().click();
  await M.getByRole('button', { name: 'Apagar conta' }).click(); await M.getByText('Conta apagada.').waitFor();
  await G.goto(origin + '/historico'); await G.waitForURL('**/login**');
  check('admin erases the account on request and its session ends', true);
  await M.getByRole('button', { name: 'Atualizar lista' }).last().click();
  await M.getByRole('button', { name: 'Liberar' }).click(); await M.getByRole('button', { name: 'Bloquear' }).waitFor();
  check('admin allows AI for a class', true);

  for (const [who, paths] of [[S, ['/trainer-hub', '/trainer', '/historico', '/vokabeln', '/freie-korrektur', '/minhas-turmas']], [T, ['/professor']], [M, ['/admin-access']], [G, ['/', '/login', '/datenschutz']]]) {
    await who.setViewportSize({ width: 360, height: 780 });
    for (const path of paths) {
      await who.goto(origin + path); await who.waitForTimeout(700);
      const found = await who.evaluate(async () => {
        const wide = document.documentElement.scrollWidth > innerWidth + 1 ? [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map(e => e.tagName + '#' + e.id + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)) : [];
        const shown = e => e.offsetParent !== null;
        const bare = [...document.querySelectorAll('input,select,textarea')].filter(shown).filter(e => !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.title).map(e => e.id || e.type);
        const mute = [...document.querySelectorAll('button,a[href]')].filter(shown).filter(e => !e.textContent.trim() && !e.getAttribute('aria-label') && !e.title && !e.querySelector('img[alt]:not([alt=""])')).map(e => e.id || e.outerHTML.slice(0, 60));
        const pics = [...document.images].filter(i => !i.hasAttribute('alt')).length;
        document.documentElement.dataset.theme = 'dark';
        await new Promise(r => setTimeout(r, 400));
        const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
        const back = e => { for (; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none') return null; const c = s.backgroundColor; if (/^rgb\(/.test(c)) return c; if (!/, 0\)$/.test(c)) return null; } return 'rgb(255,255,255)'; };
        const dim = [...document.querySelectorAll('button,a,label,h1,h2,h3,p')].filter(shown).filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && !e.disabled).filter(e => { const s = getComputedStyle(e), b = back(e); if (!b || s.opacity < 1 || !/^rgb\(/.test(s.color)) return false; const x = lum(s.color), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) < 4.5; }).map(e => e.className + '|' + e.parentElement.className + '|' + getComputedStyle(e).color + ' on ' + back(e) + '|' + e.textContent.trim().slice(0, 30));
        return { wide, bare, mute, pics, dim: [...new Set(dim)].slice(0, 5) };
      });
      const bad = Object.entries(found).filter(([, v]) => Array.isArray(v) ? v.length : v);
      check('360 px, labels and dark contrast on ' + path + (bad.length ? ' ' + JSON.stringify(Object.fromEntries(bad)) : ''), !bad.length);
    }
  }

  const second = await S.context().newPage();
  await second.goto(origin + '/historico'); await second.waitForSelector('.hist-card');
  await S.goto(origin + '/trainer-hub'); await S.click('#btnSair');
  await second.waitForURL('**/login**');
  check('signing out in one tab closes the other', true);
  await S.goto(origin + '/historico'); await S.waitForURL('**/login?next=%2Fhistorico');
  await S.click('#btnChooseLogin');
  await S.fill('#inputEmail', 'aluna@example.test');
  await S.click('#forgotLink'); await S.click('#btnSubmit');
  await S.waitForFunction(() => /enviado/.test(document.querySelector('#authMsg').textContent));
  await S.goto(link('aluna@example.test'));
  await S.waitForSelector('#formWrap', { state: 'visible' });
  check('reset token leaves the address bar', !S.url().includes('token'));
  await S.fill('#inputNovaSenha', PASS + '-neu'); await S.click('#btnSalvar'); await S.waitForURL('**/login');
  check('password reset works end to end', true);
  await S.screenshot({ path: shots + 'login-mobile.png' });
  await T.screenshot({ path: shots + 'professor.png' });
} catch (e) {
  check('browser flow finished: ' + String(e.message).split('\n').slice(0, 4).join(' '), false);
  for (const c of browser.contexts()) for (const p of c.pages()) { write('  at ' + p.url() + '\n'); await p.screenshot({ path: shots + 'fail-' + browser.contexts().indexOf(c) + '.png' }).catch(() => {}); }
}
check('no script error, CSP violation, XSS or unexpected host', !problems.length);
for (const p of new Set(problems)) write('  ' + p + '\n');
write(results.filter(Boolean).length + '/' + results.length + '\n');
await browser.close(); close();
process.exit(results.every(Boolean) ? 0 : 1);
