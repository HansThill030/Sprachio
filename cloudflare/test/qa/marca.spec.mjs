// The C3 brand: the wordmark on every public page, the icons, the start page, and the e-mails as Resend gets them.
import { test, expect } from 'playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { comeca, SENHA } from './servidor.mjs';
import { MAILS, render } from '../../src/mail.mjs';
import { LOGO_CID, LOGO_PNG } from '../../src/logo-email.mjs';

const fotos = fileURLToPath(new URL('../../.local/marca/', import.meta.url)), foto = (page, nome) => process.env.FOTOS && page.screenshot({ path: fotos + nome + '.png', fullPage: true });
mkdirSync(fotos, { recursive: true });
let qa, admin;
test.beforeAll(async () => { qa = await comeca({ resend: true }); admin = await qa.pessoa('marca.admin@example.test', 'Admin Marca', 'admin'); });
test.afterAll(() => qa?.close());

const TEMAS = { claro: ['light'], escuro: ['dark'], 'claro fixado': ['dark', 'claro'], 'escuro fixado': ['light', 'escuro'] };
const PORTAS = [['', 'Sprachio'], ['#/entrar', 'Entrar'], ['#/convite', 'Convite'], ['#/senha', 'Nova senha'], ['#/privacidade', null]];
for (const width of [320, 390, 768, 1440]) for (const [tema, [sistema, fixo]] of Object.entries(TEMAS)) test(`the wordmark at ${width} px, ${tema}`, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: sistema }), page = await context.newPage(), erros = [];
  page.on('pageerror', e => erros.push(e.message)); page.on('response', r => { if (r.status() >= 400) erros.push(r.status() + ' ' + r.url()); });
  if (fixo) await page.addInitScript(t => localStorage.setItem('sprachio:aparencia', JSON.stringify({ tema: t })), fixo);
  for (const [porta, h1] of PORTAS) {
    await page.goto(qa.origin + '/login' + porta); if (porta) await page.reload();
    await expect(page.locator('h1')).toHaveCount(1); if (h1) await expect(page.getByRole('heading', { level: 1, name: h1, exact: true })).toBeVisible();
    const logo = page.locator('.ve-marca-visual img:visible'); await expect(logo).toHaveCount(1);
    expect(await logo.getAttribute('src')).toContain(tema.startsWith('escuro') ? 'escuro' : 'claro');
    await expect.poll(() => logo.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true);
    const { width: w, height: hh } = await logo.boundingBox(); expect(Math.abs(w / hh - 1248 / 342)).toBeLessThan(.06); expect(w).toBeGreaterThanOrEqual(143);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), porta).toBeLessThanOrEqual(0);
    await expect(page.locator('header')).toContainText('Sprachio');
    if (porta.length < 9) await foto(page, [width, tema, h1].join(' ').replace(/ /g, '-'));
  }
  expect(erros).toEqual([]); await context.close();
});

test('the start page says what the site does, without a made-up exercise', async ({ page }) => {
  await page.goto(qa.origin + '/login'); await expect(page.getByRole('heading', { name: 'Escreva em alemão. Evolua a cada texto.' })).toBeVisible();
  await expect(page.getByText('Lieber Tom')).toHaveCount(0); expect(await page.getByRole('heading', { level: 3 }).allInnerTexts()).toHaveLength(3);
  for (const [papel, nome] of [['link', 'Entrar'], ['link', 'Tenho um convite']]) expect((await page.getByRole(papel, { name: nome, exact: true }).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.activeElement?.tagName)).toBeTruthy();
});

test('every icon exists, has the size it says, and the installed site has the logo without internet', async ({ page }) => {
  await page.goto(qa.origin + '/login'); const m = await page.evaluate(() => fetch('/manifest.json').then(r => r.json()));
  const medida = src => page.evaluate(s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i.naturalWidth + 'x' + i.naturalHeight); i.onerror = () => no(new Error(s)); i.src = s; }), src);
  for (const i of m.icons) expect(await medida(i.src), i.src).toBe(i.sizes);
  expect(m.icons.filter(i => i.purpose === 'maskable').map(i => i.sizes)).toEqual(['192x192', '512x512']);
  expect(await medida(await page.getAttribute('link[rel="apple-touch-icon"]', 'href'))).toBe('180x180'); await medida('/assets/favicon.svg');
  const ico = await page.request.get(qa.origin + '/favicon.ico'); expect(ico.status()).toBe(200); expect([...(await ico.body()).subarray(0, 6)]).toEqual([0, 0, 1, 0, 3, 0]);
  await expect.poll(() => page.evaluate(async () => { await navigator.serviceWorker.register('/service-worker.js'); return (await Promise.all(['logo-claro.svg', 'logo-escuro.svg', 'favicon.svg'].map(f => caches.match('/assets/' + f)))).every(Boolean); })).toBe(true);
});

for (const [tema, sistema] of [['claro', 'light'], ['escuro', 'dark']]) test(`the ${Object.keys(MAILS).length} e-mails fit a phone and a computer, ${tema}`, async ({ browser }) => {
  expect(Object.keys(MAILS)).toHaveLength(14);
  const context = await browser.newContext({ colorScheme: sistema }), page = await context.newPage();
  for (const kind of Object.keys(MAILS)) for (const width of [320, 390, 680]) {
    const html = render(kind, kind === 'code' ? '123456' : 'https://example.test/convite#token=' + 'a'.repeat(64), 'Sprachio', true).html;
    await page.setViewportSize({ width, height: 700 }); await page.setContent(html.replace('cid:' + LOGO_CID, 'data:image/png;base64,' + LOGO_PNG));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), kind + ' ' + width).toBeLessThanOrEqual(0);
    await expect.poll(() => page.locator('img').evaluate(i => i.naturalWidth)).toBe(520); await expect(page.locator('h1')).toHaveCount(1);
    const fraco = await page.evaluate(() => { // contrast of every text on what lies behind it
      const n = c => c.match(/[\d.]+/g).map(Number), l = c => { const [r, g, b] = n(c).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, ruins = [];
      for (const e of document.querySelectorAll('p,h1,a,span')) { if (![...e.childNodes].some(x => x.nodeType === 3 && x.data.trim())) continue; let f = e; while (f && (n(getComputedStyle(f).backgroundColor)[3] === 0)) f = f.parentElement; const a = l(getComputedStyle(e).color), b = l(getComputedStyle(f).backgroundColor), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (k < 4.5) ruins.push(e.textContent.slice(0, 30) + ' ' + k.toFixed(2)); }
      return ruins;
    }); expect(fraco, kind).toEqual([]);
    if (width === 390 && ['invite', 'recover', 'code'].includes(kind)) await foto(page, 'email-' + kind + '-' + tema);
  }
  await context.close();
});

test('invitation and new password, from the e-mail that Resend gets to the open account', async ({ page }) => {
  const aluno = 'marca.aluno@example.test', link = m => m.text.match(/https?:\/\/\S+#token=[0-9a-f]{64}/)[0];
  await page.goto(qa.origin + '/login#/entrar'); await page.fill('[name=email]', 'marca.admin@example.test'); await page.fill('[name=password]', SENHA); await page.locator('button[type=submit]').click(); await page.waitForURL(/segundo-passo/); await page.waitForLoadState('networkidle');
  await qa.sql("INSERT INTO auth_totp(userId,secret,confirmed) VALUES(?1,'x',1)", admin).run(); await qa.sql('UPDATE session SET aal=2 WHERE userId=?1', admin).run();
  const r = await page.evaluate(email => fetch('/api/v1/admin/invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, role: 'student' }) }).then(async x => [x.status, await x.json()]), aluno);
  expect(r[1].state, JSON.stringify(r)).toBe('mailed'); await page.context().clearCookies(); await page.evaluate(() => localStorage.clear());
  const carta = await qa.carta(aluno); expect(carta.from).toBe('Sprachio <qa@example.test>'); expect(carta.attachments).toEqual([{ filename: 'sprachio-logo.png', content: LOGO_PNG, content_id: LOGO_CID }]);
  expect(carta.html).toContain('src="cid:' + LOGO_CID + '"'); expect(carta.html).not.toMatch(/src="https?:/);
  await page.goto(link(carta)); await page.getByRole('button', { name: 'Criar minha conta' }).click(); await page.getByText('Tenho 18 anos ou mais').click(); await page.getByRole('button', { name: 'Continuar' }).click();
  await page.fill('[name=name]', 'Aluna Marca'); await page.fill('[name=password]', SENHA); await page.getByRole('button', { name: 'Criar conta' }).click(); await expect(page.locator('h1')).toHaveText('Privacidade');
  await page.context().clearCookies(); await page.evaluate(() => localStorage.clear());
  await page.goto(qa.origin + '/login#/senha'); await page.reload(); await page.fill('[name=email]', aluno); await page.getByRole('button', { name: 'Enviar o link' }).click(); await expect(page.locator('h1')).toHaveText('Veja seu e-mail');
  let nova; await expect.poll(async () => (nova = await qa.carta(aluno)).subject).toBe('Escolha uma senha nova'); expect(nova.attachments[0].content_id).toBe(LOGO_CID);
  await page.goto(link(nova)); await page.fill('[name=password]', SENHA + 'x'); await page.getByRole('button', { name: 'Guardar a senha' }).click(); await expect(page.locator('h1')).toHaveText('Senha guardada');
  await expect.poll(async () => (await qa.carta(aluno)).subject).toBe('Sua senha mudou');
  await page.goto(link(nova)); await page.reload(); await expect(page.locator('h1')).toHaveText('Link vencido');
  await page.goto(qa.origin + '/login#/entrar'); await page.fill('[name=email]', aluno); await page.fill('[name=password]', SENHA + 'x'); await page.locator('button[type=submit]').click(); await page.waitForURL(u => !u.pathname.startsWith('/login')); await expect(page.locator('h1')).toBeVisible();
});

test('a device keeps a new version whole or not at all, also while it is still spreading', async ({ page }) => {
  const guardado = () => page.evaluate(async () => { const r = await caches.match('/app/main.js'); return r ? (await r.text()).includes('versao velha') ? 'velha' : 'nova' : 'nada'; });
  const atual = await (await page.request.get(qa.origin + '/app/main.js')).text();
  qa.site.old = { '/app/main.js': atual + '\n// versao velha' };
  try {
    await page.goto(qa.origin + '/login'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
    expect(await guardado()).toBe('nada');
  } finally { qa.site.old = null; }
  await page.reload(); await expect.poll(guardado).toBe('nova');
});
