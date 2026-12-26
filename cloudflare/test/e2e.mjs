// Browser test on Chromium against the local server:  NODE_PATH=$(npm root -g) node cloudflare/test/e2e.mjs
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import app from '../src/worker.mjs';
import { totpCode, unbase32, iso } from '../src/auth.mjs';
import { localD1, serve, AUTH_SECRET } from './local.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = new URL('../.local/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
const write = process.stdout.write.bind(process.stdout);
console.log = () => {};
const DB = localD1(), mails = [];
const { origin, close } = await serve(app, { DB, AUTH_SECRET, MAIL_FROM: 't@example.test', EMAIL: { send: async m => { mails.push(m); } } });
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

try {
  const S = await device({ viewport: { width: 390, height: 844 } }), T = await device();
  await S.addInitScript(() => localStorage.setItem('sprachio_onboarding_visto', '1'));
  await T.addInitScript(() => localStorage.setItem('sprachio_onboarding_visto', '1'));
  await register(S, 'aluna@example.test', 'Aluna Teste');
  check('sign-up and mail link land on the hub', S.url().endsWith('/trainer-hub'));
  check('no session token readable by scripts', await S.evaluate(() => !document.cookie && !Object.keys(localStorage).some(k => /token|sb-/.test(k))));
  await register(T, 'prof@example.test', 'Prof Teste');
  await DB.prepare("UPDATE perfis SET role='teacher' WHERE nome='Prof Teste'").run();

  await T.goto(origin + '/professor');
  await T.waitForURL('**/email-verification');
  await T.waitForSelector('#enroll:not([hidden])');
  const secret = unbase32(await T.textContent('#secret'));
  await T.fill('#code', await totpCode(secret, Math.floor(Date.now() / 30000)));
  await T.click('#verify');
  await T.waitForURL('**/professor');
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
  await S.goto(origin + '/historico'); await S.waitForSelector('.hist-card');
  check('history lists the three exercises', await S.locator('.hist-card').count() === 3);
  await DB.prepare("UPDATE vocabulario SET proxima_revisao='2026-01-01'").run();
  await S.goto(origin + '/vokabeln'); await S.click('#cardReview'); await S.click('[data-r=leicht]');
  await S.waitForFunction(() => document.querySelector('#statFaellig').textContent === '2');
  check('vocabulary review is saved', true);
  await S.goto(origin + '/minhas-turmas'); await S.waitForSelector('.turma-card');
  await S.goto(origin + '/freie-korrektur'); await S.waitForSelector('#turmaAufgabenList .turma-aufgabe-item');
  check('classes and free correction open by direct address', true);
  await S.goBack(); await S.waitForSelector('.turma-card');
  check('back button keeps the session', true);
  await S.waitForTimeout(500);
  const cached = await S.evaluate(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname)))).flat());
  check('service worker caches no API answer', cached.length > 0 && !cached.some(p => p.startsWith('/api/')));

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
