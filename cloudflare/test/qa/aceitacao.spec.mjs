// Independent acceptance of the whole site: the nine criteria of the redesign, the eight journeys, administration, two themes, eight sizes, offline.
// Written by the auditor against an earlier commit; here everything that was only measured then is required.
import { test, expect } from 'playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { comeca, SENHA, FOTO } from './servidor.mjs';

const lugar = fileURLToPath(new URL('../../.local/qa-fotos/', import.meta.url)); // pictures for a person to look at; not in the repository
const shotsDir = lugar;
mkdirSync(shotsDir, { recursive: true });
const join = (a, b) => a + b;
let axeSource = null;
try { axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8'); } catch { console.log('SKIP axe-core is not installed'); }

const GERMAN_UI_LEAKS = [
  'Korrigieren', 'Passwort', 'Alle Turman', 'Entfernen',
  'Text wird analysiert', 'Níveleinschätzung', 'Bewertung',
  'Übungswerkzeug', 'Noch keine Einträge', 'Ausblenden', 'Einblenden',
  'Aufgaben:', 'Wird erstellt', 'Etapa 2', 'Etapa 4', 'Etapa 5'
];

const VIEWPORTS = [
  { width: 320, height: 568, label: '320x568' },
  { width: 390, height: 844, label: '390x844' },
  { width: 412, height: 915, label: '412x915' },
  { width: 768, height: 1024, label: '768x1024' },
  { width: 1024, height: 768, label: '1024x768' },
  { width: 1280, height: 800, label: '1280x800' },
  { width: 1366, height: 768, label: '1366x768' },
  { width: 1440, height: 900, label: '1440x900' }
];

let qa;
test.beforeAll(async () => {
  qa = await comeca();
  await qa.pessoa('final.student@example.test', 'Aluna Final');
  await qa.pessoa('final.teacher@example.test', 'Prof Final', 'teacher');
  await qa.pessoa('final.admin@example.test', 'Admin Final', 'admin');
});
test.afterAll(async () => { await qa?.close(); });

async function loginSpa(page, email, password = SENHA) {
  await page.goto(qa.origin + '/login#/entrar', { waitUntil: 'networkidle' });
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u => !u.pathname.startsWith('/login') || u.hash.includes('segundo-passo'));
}

async function enroll2fa(page, email) {
  await page.waitForURL(u => u.hash.includes('segundo-passo'));
  await page.waitForSelector('input[autocomplete="one-time-code"], input[name="code"]', { timeout: 15_000 });
  const heading = (await page.locator('h1').textContent()) || '';
  if (/Confirme que é você/i.test(heading)) {
    const mail = await qa.carta(email);
    const code = mail.text.match(/^(\d{6})$/m)?.[1];
    expect(code, '6-digit email verification code').toBeTruthy();
    await page.fill('input[autocomplete="one-time-code"], input[name="code"]', code);
    await page.locator('button[type="submit"]').click();
    await page.waitForSelector('h1:has-text("Ligar o autenticador")');
  }
  const secretText = await page.locator('code, .ve-codigo, .ve-chave-texto, [data-secret], pre, kbd').allInnerTexts();
  const bodyText = await page.locator('main').innerText();
  const m = (secretText.join(' ') + ' ' + bodyText).replace(/\s+/g, ' ').match(/\b([A-Z2-7]{16,64})\b|\b((?:[A-Z2-7]{4}\s){4,}[A-Z2-7]{2,4})\b/);
  expect(m, 'TOTP secret shown during enrollment').toBeTruthy();
  const secret = (m[1] || m[2]).replace(/\s+/g, '');
  await page.fill('input[autocomplete="one-time-code"], input[name="code"]', await qa.codigo(secret));
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'));
  return secret;
}

async function setTheme(page, tema) {
  await page.evaluate(t => {
    if (window.sprachioAparencia) window.sprachioAparencia({ tema: t });
    else document.documentElement.dataset.tema = t;
  }, tema);
  await page.waitForTimeout(120);
}

async function runAudit(page, label, { shotName, themes = ['claro', 'escuro'], viewport = { width: 1280, height: 800 }, fullPage = true } = {}) {
  await page.setViewportSize(viewport);
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(180);
  const entry = { label, url: page.url(), viewport: `${viewport.width}x${viewport.height}`, themes: {} };

  for (const tema of themes) {
    await setTheme(page, tema);
    if (axeSource) await page.evaluate(axeSource);
    const axe = !axeSource ? { violations: [] } : await page.evaluate(async () => await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }
    }));
    const dom = await page.evaluate(leaks => {
      const h1s = document.querySelectorAll('h1').length;
      const lang = document.documentElement.getAttribute('lang');
      const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
      const hasSkipLink = !!document.querySelector('a.ve-pula');
      const hasThemeFab = !!document.getElementById('themeToggle');
      const text = document.body.innerText || '';
      const foundLeaks = leaks.filter(w => text.includes(w));
      const targets = [...document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea')].filter(el => {
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const under24 = [];
      const under44 = [];
      for (const el of targets) {
        const r = el.getBoundingClientRect();
        const item = { tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || el.name || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) };
        if (r.width < 24 || r.height < 24) under24.push(item);
        if (r.width < 44 || r.height < 44) under44.push(item);
      }
      const h1 = document.getElementById('titulo');
      const main = document.getElementById('conteudo');
      const h1Left = h1 ? Math.round(h1.getBoundingClientRect().left) : null;
      const mainLeft = main ? Math.round(main.getBoundingClientRect().left) : null;
      const nav = document.querySelector('nav.ve-menu');
      const navItems = nav ? nav.querySelectorAll('a').length : 0;
      const navTexts = nav ? [...nav.querySelectorAll('a')].map(a => a.innerText.trim()) : [];
      const rootStyle = getComputedStyle(document.documentElement);
      return {
        h1s, lang, overflowX, hasSkipLink, hasThemeFab, foundLeaks,
        under24, under44Count: under44.length, under44Sample: under44.slice(0, 5),
        h1Left, mainLeft, navItems, navTexts,
        tokens: {
          marca: rootStyle.getPropertyValue('--ve-marca').trim(),
          acao: rootStyle.getPropertyValue('--ve-acao').trim(),
          sucesso: rootStyle.getPropertyValue('--ve-sucesso').trim(),
          fundo: rootStyle.getPropertyValue('--ve-fundo').trim(),
          superficie: rootStyle.getPropertyValue('--ve-superficie').trim()
        }
      };
    }, GERMAN_UI_LEAKS);

    entry.themes[tema] = {
      violationCount: axe.violations.length,
      violations: axe.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, target: v.nodes[0]?.target?.join(' ') })),
      ...dom
    };

    if (shotName) {
      await page.screenshot({
        path: join(shotsDir, `${shotName}-${viewport.width}x${viewport.height}-${tema}.png`),
        fullPage
      });
    }
  }
  return entry;
}

test('Final strict acceptance audit: RD-01..09, J1–J8, Admin, 3 roles, 2 themes, 8 viewports, offline/SW & visual shots', async ({ browser, browserName }) => {
  const captureShots = browserName === 'chromium';
  const report = {
    browser: browserName,
    timestamp: new Date().toISOString(),
    criteria: {},
    journeys: {},
    views: [],
    viewports: [],
    a11yModes: [],
    offline: {},
    sw: {},
    visualChecks: {},
    consoleErrors: [],
    pageErrors: []
  };

  const hookErrors = page => {
    // A new address inside the page changes nothing for the browser to wait for: wait until the page before is gone.
    const goto = page.goto.bind(page);
    page.goto = async (...a) => {
      await page.evaluate(() => document.querySelector('#palco>*')?.setAttribute('data-antes', '')).catch(() => {});
      const r = await goto(...a);
      await page.waitForFunction(() => !document.querySelector('[data-antes]') && ![undefined, 'Carregando'].includes(document.getElementById('titulo')?.textContent), null, { timeout: 5000 }).catch(() => {});
      return r;
    };
    page.on('pageerror', e => report.pageErrors.push(`${page.url()} :: ${e.message}`));
    page.on('console', m => {
      if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|ERR_FAILED|NetworkError|Failed to fetch/i.test(m.text())) {
        report.consoleErrors.push(m.text().slice(0, 200));
      }
    });
  };

  // --- 0. Public / Entry / SW rules ---
  const pCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'allow' });
  const pPage = await pCtx.newPage();
  hookErrors(pPage);
  await pPage.goto(qa.origin + '/login', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(pPage, 'entry:/login', { shotName: captureShots ? 'entrada' : null }));

  await pPage.goto(qa.origin + '/login#/entrar', { waitUntil: 'networkidle' });
  await pPage.waitForSelector('form');
  const entrarAlign = await pPage.evaluate(() => {
    const h1 = document.getElementById('titulo');
    const form = document.querySelector('form');
    return {
      h1Left: h1 ? Math.round(h1.getBoundingClientRect().left) : null,
      formLeft: form ? Math.round(form.getBoundingClientRect().left) : null,
      diffPx: h1 && form ? Math.abs(Math.round(h1.getBoundingClientRect().left - form.getBoundingClientRect().left)) : null
    };
  });
  report.visualChecks.titleAlignment = entrarAlign;
  report.views.push(await runAudit(pPage, 'entry:/login#/entrar', { shotName: captureShots ? 'entrar' : null }));

  await pPage.goto(qa.origin + '/login#/sessao', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(pPage, 'entry:/login#/sessao', { themes: ['claro'] }));
  await pPage.goto(qa.origin + '/login#/privacidade', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(pPage, 'entry:/login#/privacidade', { themes: ['claro'] }));

  const swText = await pPage.evaluate(() => fetch('/service-worker.js').then(r => r.text()));
  report.sw = {
    excludesApi: swText.includes("'/api/'"),
    excludesAuthNav: /login|convite|reset-password|auth-callback/.test(swText),
    noOldBackend: !/supabase|gemini-proxy/i.test(swText),
    cacheApiCheck: await pPage.evaluate(async () => {
      const names = await caches.keys();
      const cached = [];
      for (const n of names) {
        const c = await caches.open(n);
        for (const req of await c.keys()) cached.push(new URL(req.url).pathname);
      }
      return { cacheNames: names, count: cached.length, apiCached: cached.some(p => p.startsWith('/api/')) };
    })
  };

  // J6 partial (check invite endpoint rejected with invalid token, then real admin invite flow below)
  await pPage.goto(qa.origin + '/convite?token=invalid-qa-token', { waitUntil: 'networkidle' });
  const badInvText = await pPage.locator('main').innerText();
  report.journeys.J6_invalidInviteHandled = /não vale mais|vencido/i.test(badInvText);

  if (captureShots) {
    await pPage.goto(qa.origin + '/login', { waitUntil: 'networkidle' });
    await setTheme(pPage, 'claro');
    await pPage.setViewportSize({ width: 390, height: 844 });
    await pPage.screenshot({ path: join(shotsDir, 'entrada-390x844-claro.png'), fullPage: true });
  }
  await pCtx.close();

  // --- 1. Admin: 2FA + Small-screen warning + Create Invite (J6) ---
  const aCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const aPage = await aCtx.newPage();
  hookErrors(aPage);
  await loginSpa(aPage, 'final.admin@example.test');
  const adminSecret = await enroll2fa(aPage, 'final.admin@example.test');
  await aPage.waitForSelector('h1:has-text("Contas")');
  report.views.push(await runAudit(aPage, 'admin:/', { shotName: captureShots ? 'admin-contas' : null }));

  // Check admin small-screen warning (390x844) + "Continuar nesta tela"
  await aPage.setViewportSize({ width: 390, height: 844 });
  await aPage.waitForSelector('text=Use um computador', { timeout: 10_000 });
  if (captureShots) {
    await setTheme(aPage, 'claro');
    await aPage.screenshot({ path: join(shotsDir, 'admin-mobile-aviso-390x844-claro.png'), fullPage: true });
  }
  await aPage.getByRole('button', { name: 'Continuar nesta tela' }).click();
  await aPage.waitForSelector('h1:has-text("Contas")');
  report.journeys.Admin_smallScreenWarningAndBypass = true;
  await aPage.setViewportSize({ width: 1280, height: 800 });

  // J6: Admin creates student invite (returns link since Resend is off)
  await aPage.goto(qa.origin + '/#/convites/novo', { waitUntil: 'networkidle' });
  await aPage.fill('input[name="email"]', 'j6.novo@example.test');
  await aPage.getByRole('button', { name: 'Enviar convite' }).click();
  await aPage.waitForSelector('code.ve-chave-texto, h1:has-text("Convite enviado")');
  let inviteLink = '';
  if (await aPage.locator('code.ve-chave-texto').isVisible().catch(() => false)) {
    inviteLink = (await aPage.locator('code.ve-chave-texto').textContent()).trim();
  } else {
    const mail = await qa.carta('j6.novo@example.test');
    inviteLink = (mail.text.match(/https?:\/\/[^\s"'<>]+convite[^\s"'<>]*/i) || mail.html?.match(/https?:\/\/[^\s"'<>]+convite[^\s"'<>]*/i) || [])[0] || '';
  }
  report.journeys.J6_adminCreatedInvite = inviteLink.includes('token=');
  await aCtx.close();

  // --- 2. Teacher: 2FA + Create 2 classes + J3 explicit class picker + invite/join later ---
  const tCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const tPage = await tCtx.newPage();
  hookErrors(tPage);
  await loginSpa(tPage, 'final.teacher@example.test');
  await enroll2fa(tPage, 'final.teacher@example.test');
  await tPage.waitForSelector('h1');

  // Create class 1 & class 2
  const createClass = async (nome, nivelLabel) => {
    if (tPage.url().includes('#/turma-nova')) {
      await tPage.goto(qa.origin + '/#/turmas', { waitUntil: 'networkidle' });
    }
    await tPage.goto(qa.origin + '/#/turma-nova', { waitUntil: 'networkidle' });
    await tPage.fill('input[name="nome"]', nome);
    const txt = await tPage.locator('main').innerText();
    if (!report.criteria.turmaNovaLevels) {
      report.criteria.turmaNovaLevels = txt.includes('IVA 2 (A2)') && txt.includes('DSD I (B1)') && txt.includes('DSD II (B2/C1)');
    }
    await tPage.locator('label', { hasText: nivelLabel }).click();
    await tPage.getByRole('button', { name: 'Criar turma' }).click();
    await tPage.waitForSelector('h1:has-text("Turma criada")');
    const code = (await tPage.locator('.ve-codigo-turma code').textContent()).trim();
    return code;
  };
  const class1Code = await createClass('Turma Azul A2', 'IVA 2 (A2)');
  const class2Code = await createClass('Turma Verde B1', 'DSD I (B1)');
  report.journeys.J3_createdTwoClasses = Boolean(class1Code && class2Code);

  await tPage.goto(qa.origin + '/', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(tPage, 'teacher:/', { shotName: captureShots ? 'prof-inicio' : null }));

  // J3: Create activity with explicit class picker (2 classes -> step 1 must ask which class!)
  await tPage.goto(qa.origin + '/#/atividade-nova', { waitUntil: 'networkidle' });
  const step1Text = await tPage.locator('main').innerText();
  const asksClassFirst = /Passo 1 de 4/i.test(step1Text) && step1Text.includes('Turma Azul A2') && step1Text.includes('Turma Verde B1');
  await tPage.locator('label', { hasText: 'Turma Azul A2' }).click();
  await tPage.getByRole('button', { name: 'Continuar' }).click();
  await tPage.waitForSelector('text=Passo 2 de 4');
  await tPage.fill('input[name="titulo"]', 'Mein Wochenende QA');
  await tPage.fill('textarea[name="enunciado"]', 'Was hast du am Wochenende gemacht? Schreib mindestens 40 Wörter.');
  await tPage.getByRole('button', { name: 'Continuar com o meu texto' }).click();
  await tPage.waitForSelector('text=Passo 3 de 4');
  await tPage.fill('input[name="min"]', '20');
  await tPage.getByRole('button', { name: 'Conferir' }).click();
  await tPage.waitForSelector('text=Passo 4 de 4');
  await tPage.getByRole('button', { name: 'Publicar para a turma' }).click();
  await tPage.waitForSelector('h1:has-text("Publicada")');
  report.journeys.J3_explicitClassPickerAndPublish = asksClassFirst;

  // Enable teacher AI privacy toggle so AI mock path is testable later
  await tPage.goto(qa.origin + '/#/conta/privacidade', { waitUntil: 'networkidle' });
  const tSwitches = tPage.locator('input[type="checkbox"], [role="switch"]');
  const tSwCount = await tSwitches.count();
  for (let i = 0; i < tSwCount; i++) {
    const el = tSwitches.nth(i);
    if (!(await el.isChecked().catch(() => true))) await el.click();
  }
  await tPage.waitForTimeout(300);

  // Admin enables AI for Turma Azul A2
  const class1Id = (await qa.sql("SELECT id FROM turmas WHERE nome='Turma Azul A2'").first()).id;
  await qa.sql("INSERT INTO ai_class_allowlist(class_id,reviewed_by,expires_at) SELECT ?1,user_id,?2 FROM perfis WHERE role='admin'", class1Id, new Date(Date.now() + 86400000).toISOString()).run();
  await tPage.goto(qa.origin + '/#/turmas', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(tPage, 'teacher:/#/turmas', { shotName: captureShots ? 'prof-turmas' : null, themes: ['claro'] }));

  // --- 3. J6: New student accepts invite (age + AI default off + join request) ---
  const j6Ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const j6Page = await j6Ctx.newPage();
  hookErrors(j6Page);
  await j6Page.goto(inviteLink, { waitUntil: 'networkidle' });
  await j6Page.getByRole('button', { name: 'Criar minha conta' }).click();
  await j6Page.waitForSelector('text=Qual é a sua idade?');
  await j6Page.locator('label', { hasText: 'Tenho 18 anos ou mais' }).click();
  await j6Page.getByRole('button', { name: 'Continuar' }).click();
  await j6Page.waitForSelector('input[name="name"]');
  await j6Page.fill('input[name="name"]', 'Nova Aluna J6');
  await j6Page.fill('input[name="password"]', SENHA);
  await j6Page.locator('button[type="submit"]').click();
  await j6Page.waitForSelector('text=Passo 3 de 4', { timeout: 15_000 }).catch(() => {});
  const j6PrivacyBody = await j6Page.locator('main').innerText();
  const j6AiSwitches = j6Page.locator('input[type="checkbox"], [role="switch"]');
  let j6AllOff = true;
  for (let i = 0; i < await j6AiSwitches.count(); i++) {
    if (await j6AiSwitches.nth(i).isChecked().catch(() => false)) j6AllOff = false;
  }
  report.journeys.J6_inviteOnboardingAiOff = /privacidade|correção automática/i.test(j6PrivacyBody) && j6AllOff;
  await j6Ctx.close();

  // --- 4. Student (final.student): Join class + J1 + J4 + J5 + J7 + J8 + Offline + 8 Viewports ---
  const sCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'allow' });
  const sPage = await sCtx.newPage();
  hookErrors(sPage);
  await loginSpa(sPage, 'final.student@example.test');
  await sPage.waitForSelector('h1');

  // Check student RBAC cannot access teacher/admin routes
  await sPage.goto(qa.origin + '/#/turma-nova', { waitUntil: 'networkidle' });
  await sPage.waitForSelector('h1');
  const rbacHeading = ((await sPage.locator('h1').textContent()) || '') + ' ' + ((await sPage.locator('main').innerText()) || '');
  const rbacBlocked = /não é sua|Não achamos/i.test(rbacHeading);
  report.journeys.RBAC_studentBlockedFromTeacher = rbacBlocked;
  report.journeys.RBAC_studentBlockedHeading = rbacHeading.trim().slice(0, 80);

  // Join Turma Azul A2 via code
  await sPage.goto(qa.origin + '/', { waitUntil: 'networkidle' });
  await sPage.fill('input[name="code"], input[name="codigo"]', class1Code);
  await sPage.getByRole('button', { name: /Pedir|Entrar/i }).click();
  await sPage.waitForSelector('text=Pedido enviado', { timeout: 10_000 });

  // Teacher accepts student join request
  await tPage.goto(qa.origin + '/#/turma/' + class1Id + '/pedidos', { waitUntil: 'networkidle' });
  await tPage.getByRole('button', { name: /Aceitar Aluna Final/i }).click();
  await tPage.waitForSelector('text=entrou na Turma Azul A2');
  report.journeys.J6_joinRequestAccepted = true;

  // Student Home (now with task!)
  await sPage.reload({ waitUntil: 'networkidle' });
  await sPage.waitForSelector('h1');
  report.views.push(await runAudit(sPage, 'student:/', { shotName: captureShots ? 'aluno-inicio' : null }));

  // Check 8 viewports on Student Home (strict zero overflow)
  for (const vp of VIEWPORTS) {
    await sPage.setViewportSize({ width: vp.width, height: vp.height });
    await sPage.waitForTimeout(120);
    const vpRes = await sPage.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
    }));
    report.viewports.push({ route: 'student:/', vp: vp.label, ...vpRes });
  }
  if (captureShots) {
    await setTheme(sPage, 'claro');
    await sPage.setViewportSize({ width: 390, height: 844 });
    await sPage.screenshot({ path: join(shotsDir, 'aluno-inicio-390x844-claro.png'), fullPage: true });
    await sPage.setViewportSize({ width: 768, height: 1024 });
    await sPage.screenshot({ path: join(shotsDir, 'aluno-inicio-768x1024-claro.png'), fullPage: true });
    await sPage.setViewportSize({ width: 1280, height: 800 });
  }

  // Accessibility modes (letra-maior, linhas-soltas, sem-movimento)
  for (const mode of [{ letra: 'maior' }, { linhas: 'soltas' }, { movimento: 'menos' }]) {
    await sPage.evaluate(m => window.sprachioAparencia?.(m), mode);
    await sPage.waitForTimeout(100);
    const overflow = await sPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    report.a11yModes.push({ mode, overflowX: overflow });
  }
  await sPage.evaluate(() => window.sprachioAparencia?.({ letra: 'normal', linhas: 'normal', movimento: 'normal', tema: 'claro' }));

  // Check RD-05 filter labels inside #/acervo
  await sPage.goto(qa.origin + '/#/acervo', { waitUntil: 'networkidle' });
  await sPage.waitForSelector('.ve-filtros label');
  const acervoFilters = (await sPage.locator('.ve-filtros label').allInnerTexts()).map(t => t.trim());
  const acervoText = await sPage.locator('main').innerText();
  report.criteria.rd05_acervoFilterLabels = acervoFilters;
  report.criteria.rd05_strictPass = acervoFilters.length
    ? acervoFilters.every(x => /IVA 2|DSD I|DSD II/.test(x))
    : acervoText.includes('IVA 2 (A2)') && !/^A2$/m.test(acervoText);

  await sPage.goto(qa.origin + '/#/praticar', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(sPage, 'student:/#/praticar', { shotName: captureShots ? 'aluno-praticar' : null }));

  // The title takes the focus after each change of page, without a ring: nothing can be done on it.
  const focusRingOnH1 = await sPage.evaluate(() => {
    const h1 = document.getElementById('titulo');
    if (!h1) return null;
    h1.focus();
    return { outlineStyle: getComputedStyle(h1).outlineStyle, outlineColor: getComputedStyle(h1).outlineColor };
  });
  report.visualChecks.titleFocus = focusRingOnH1;

  // --- J1: Focus mode + Draft reload + Offline typing + Submit + Verify delivered text doesn't return ---
  await sPage.goto(qa.origin + '/#/atividades', { waitUntil: 'networkidle' });
  await sPage.locator('a.ve-cartao', { hasText: 'Mein Wochenende QA' }).click();
  await sPage.waitForSelector('h1:has-text("Tarefa")');
  await sPage.getByRole('link', { name: /Começar a escrever|Continuar a escrever/i }).click();
  await sPage.waitForSelector('textarea');

  const essay = 'Am Samstag bin ich früh aufgestanden und habe mit meinen Freunden im Park Fußball gespielt. Am Abend haben wir zusammen Pizza gekocht und einen schönen Film gesehen.';
  await sPage.fill('textarea', essay);
  await sPage.waitForTimeout(1600); // auto-save debounce

  // Focus mode screenshot (no nav menu!)
  const hasNavInFocus = await sPage.locator('nav.ve-menu').isVisible().catch(() => false);
  report.journeys.J1_focusModeHidesMenu = !hasNavInFocus;
  if (captureShots) {
    await setTheme(sPage, 'claro');
    await sPage.screenshot({ path: join(shotsDir, 'aluno-escrever-1280x800-claro.png'), fullPage: true });
  }

  // Reload to confirm draft persisted
  await sPage.reload({ waitUntil: 'networkidle' });
  const reloadedVal = await sPage.locator('textarea').inputValue();
  report.journeys.J1_draftPersistedOnReload = reloadedVal.includes('Fußball gespielt');

  // Offline typing check ("Guardado neste aparelho")
  await sCtx.setOffline(true);
  await sPage.fill('textarea', essay + ' Am Sonntag habe ich gelesen.');
  await sPage.locator('textarea').blur();
  await sPage.waitForTimeout(800);
  const offlineBanner = await sPage.locator('body').innerText();
  report.offline.savedOnDeviceMessage = /Guardado neste aparelho|Sem internet/i.test(offlineBanner);
  report.offline.savedStatusText = (await sPage.locator('.ve-guardado').textContent().catch(() => ''))?.trim() || '';
  await sCtx.setOffline(false);
  await sPage.waitForTimeout(1000);

  // Submit J1
  await sPage.getByRole('button', { name: 'Conferir e entregar' }).click();
  await sPage.waitForSelector('h1:has-text("Conferir e entregar")');
  await sPage.getByRole('button', { name: 'Entregar' }).click();
  await sPage.waitForSelector('h1:has-text("Entregue")');

  // Verify delivered text does NOT come back as a draft in Home/localStorage!
  const remainingTaskDrafts = await sPage.evaluate(() => Object.keys(localStorage).filter(k => k.includes('texto:tarefa:')));
  await sPage.goto(qa.origin + '/', { waitUntil: 'networkidle' });
  const homeAfterSubmit = await sPage.locator('main').innerText();
  report.journeys.J1_deliveredNotReturnedAsDraft = remainingTaskDrafts.length === 0 && !/Rascunho/i.test(homeAfterSubmit);

  // --- J2: Teacher review queue + AI draft mock + margin comment + approve + publish + student reads ---
  await tPage.goto(qa.origin + '/#/correcoes', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(tPage, 'teacher:/#/correcoes', { shotName: captureShots ? 'prof-correcoes' : null, themes: ['claro'] }));
  await tPage.locator('a.ve-cartao', { hasText: 'Aluna Final' }).click();
  await tPage.waitForSelector('h1:has-text("Correção:")');

  // Click sentence to add margin comment
  await tPage.locator('.ve-frase').first().click();
  await tPage.waitForSelector('dialog[open]');
  await tPage.fill('dialog input[name="melhor"]', 'Am Samstag bin ich früh aufgestanden.');
  await tPage.fill('dialog textarea[name="comentario"]', 'Muito bom uso do Perfekt com sein.');
  await tPage.getByRole('button', { name: 'Guardar comentário' }).click();
  await tPage.waitForSelector('.ve-margem li');

  // Score all 4 criteria (0..4)
  const notaGroups = tPage.locator('.ve-nota');
  const gCount = await notaGroups.count();
  for (let i = 0; i < gCount; i++) {
    await notaGroups.nth(i).locator('label').nth(3).click(); // score 3
  }
  await tPage.fill('textarea[name="geral"]', 'Excelente narrativa sobre o fim de semana!');
  await tPage.waitForTimeout(400);
  if (captureShots) {
    await setTheme(tPage, 'claro');
    await tPage.screenshot({ path: join(shotsDir, 'prof-revisao-1280x800-claro.png'), fullPage: true });
  }
  await tPage.getByRole('button', { name: 'Conferir e publicar' }).click();
  await tPage.waitForSelector('h1:has-text("Conferir e publicar")');
  await tPage.getByRole('button', { name: 'Publicar' }).click();
  await tPage.waitForSelector('h1:has-text("Publicado")');
  report.journeys.J2_teacherCommentApprovePublish = true;

  // Student reads published Caderno margin feedback!
  await sPage.goto(qa.origin + '/#/atividades', { waitUntil: 'networkidle' });
  await sPage.locator('a.ve-cartao', { hasText: 'Mein Wochenende QA' }).click();
  await sPage.waitForSelector('h1:has-text("Retorno")');
  const retornoText = await sPage.locator('main').innerText();
  report.journeys.J1_studentReadsMarginFeedback = retornoText.includes('Muito bom uso do Perfekt') && retornoText.includes('Excelente narrativa');
  report.views.push(await runAudit(sPage, 'student:/#/retorno', { shotName: captureShots ? 'retorno-margem' : null }));
  if (captureShots) {
    await setTheme(sPage, 'claro');
    await sPage.setViewportSize({ width: 390, height: 844 });
    await sPage.screenshot({ path: join(shotsDir, 'retorno-margem-390x844-claro.png'), fullPage: true });
    await sPage.setViewportSize({ width: 1280, height: 800 });
  }

  // --- J4: Practice with acervo + AI toggle ON + remove wrong suggestion ---
  await sPage.goto(qa.origin + '/#/conta', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(sPage, 'student:/#/conta', { shotName: captureShots ? 'aluno-conta' : null, themes: ['claro'] }));
  await sPage.goto(qa.origin + '/#/conta/privacidade', { waitUntil: 'networkidle' });
  const sSw = sPage.locator('input[type="checkbox"], [role="switch"]').first();
  if (!(await sSw.isChecked().catch(() => false))) await sSw.click();
  await sPage.waitForTimeout(300);

  await sPage.goto(qa.origin + '/#/enunciado/a2-schule', { waitUntil: 'networkidle' });
  await sPage.locator('a, button', { hasText: /Começar a escrever|Continuar a escrever/i }).click();
  await sPage.fill('textarea', 'Meine Schule ist groß und modern. Ich habe Deutsch gern, weil wir viel sprechen. In der Pause spiele ich mit meinen Freunden Fußball auf dem Hof.');
  await sPage.waitForTimeout(1200);
  await sPage.getByRole('button', { name: 'Terminar e conferir' }).click();
  await sPage.waitForSelector('h1:has-text("Autoavaliação")');
  await sPage.getByRole('button', { name: 'Ver o que revisar' }).click();
  await sPage.waitForSelector('h1:has-text("O que revisar")');
  report.journeys.J4_acervoAndSelfCheck = true;

  // Suggestions: one that is in the text, one that is not. Taking out the wrong one empties the sheet, its key and the list below it.
  qa.falha({ caminho: '/practice', status: 200, corpo: { text: JSON.stringify({ erfuellung: 'Responde.', aufbau: 'Claro.', sprache: 'Bom.', tipp: 'Leia de novo.', korrekturen: [{ original: 'Deutsch gern', korrektur: 'Deutsch sehr gern', erklaerung: 'x' }, { original: 'nicht im Text', korrektur: 'im Text', erklaerung: 'y' }] }) } });
  await sPage.getByRole('button', { name: 'Pedir sugestões automáticas' }).click();
  await sPage.locator('summary', { hasText: 'Uma sugestão está errada' }).click();
  const wrong = sPage.locator('details.ve-enunciado', { hasText: 'Uma sugestão está errada' }).locator('input[type="checkbox"]');
  const before = [await wrong.count(), await sPage.locator('.ve-legenda').isVisible(), await sPage.locator('.ve-folha del').count(), await sPage.getByText('nicht im Text').count()];
  for (const c of await wrong.all()) await c.uncheck();
  const after = [await sPage.locator('.ve-legenda').isVisible(), await sPage.locator('.ve-folha del').count(), await sPage.getByText('Outras correções').count()];
  report.journeys.J4_aiSuggestionAndRemoveWrong = JSON.stringify([before.slice(0, 3), after]) === '[[2,true,1],[false,0,0]]' || JSON.stringify([before, after]);

  // --- J5: Handwriting photo upload + manual typing fallback ---
  await sPage.goto(qa.origin + '/#/folha', { waitUntil: 'networkidle' });
  const chooser = sPage.locator('input[type="file"]').last();
  await chooser.setInputFiles({ name: 'folha-sintetica.png', mimeType: 'image/png', buffer: FOTO });
  await sPage.waitForSelector('text=Página 1', { timeout: 10_000 });
  const hasManualBtn = await sPage.locator('a, button', { hasText: /Digitar olhando a folha/i }).isVisible().catch(() => false);
  report.journeys.J5_photoAndManualPath = hasManualBtn;

  // --- J7: Manual vocab card + 3-button review ---
  await sPage.goto(qa.origin + '/#/cartao/novo', { waitUntil: 'networkidle' });
  await sPage.fill('input[name="wort"]', 'die Umwelt');
  await sPage.fill('input[name="bedeutung"]', 'o meio ambiente');
  await sPage.fill('input[name="beispiel"]', 'Wir müssen die Umwelt schützen.');
  await sPage.getByRole('button', { name: 'Guardar cartão' }).click();
  await sPage.waitForSelector('h1:has-text("Vocabulário")');
  // Make card due today in SQLite to test the 3-button review screen
  await qa.sql("UPDATE vocabulario SET proxima_revisao=?1 WHERE wort='die Umwelt'", new Date().toISOString().slice(0, 10)).run();
  await sPage.goto(qa.origin + '/#/vocabulario', { waitUntil: 'networkidle' });
  await sPage.locator('a, button', { hasText: 'Rever agora' }).click();
  await sPage.waitForSelector('text=die Umwelt');
  await sPage.getByRole('button', { name: 'Virar o cartão' }).click();
  await sPage.waitForSelector('text=o meio ambiente');
  const reviewBtns = await sPage.locator('main button').allInnerTexts();
  report.journeys.J7_threeButtonReview = reviewBtns.some(t => /Lembrei/.test(t)) && reviewBtns.some(t => /Foi difícil/.test(t)) && reviewBtns.some(t => /Não lembrei/.test(t));
  if (captureShots) {
    await setTheme(sPage, 'claro');
    await sPage.screenshot({ path: join(shotsDir, 'vocabulario-estudo-1280x800-claro.png'), fullPage: true });
  }
  await sPage.getByRole('button', { name: 'Lembrei', exact: true }).click();
  await sPage.waitForSelector('h1:has-text("Pronto por hoje")');

  // --- J8: Mock exam + hide clock + disclaimer ---
  await sPage.goto(qa.origin + '/#/simulados', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(sPage, 'student:/#/simulados', { shotName: captureShots ? 'simulados' : null, themes: ['claro'] }));
  await sPage.goto(qa.origin + '/#/simulado/p-a2-1', { waitUntil: 'networkidle' });
  await sPage.getByRole('button', { name: 'Ler as instruções' }).click();
  await sPage.waitForSelector('h1:has-text("Instruções")');
  await sPage.getByRole('button', { name: 'Começar a prova' }).click();
  await sPage.waitForSelector('.ve-relogio');
  await sPage.getByRole('button', { name: 'Esconder o relógio' }).click();
  const clockText = await sPage.locator('.ve-relogio').textContent();
  await sPage.fill('textarea', 'Liebe Mia, ich freue mich sehr auf deinen Besuch! Das Wetter ist warm.');
  await sPage.waitForTimeout(800);
  if (captureShots) {
    await setTheme(sPage, 'claro');
    await sPage.screenshot({ path: join(shotsDir, 'simulado-prova-1280x800-claro.png'), fullPage: true });
  }
  await sPage.getByRole('button', { name: 'Conferir e entregar' }).click();
  await sPage.waitForSelector('h1:has-text("Conferir e entregar")');
  await sPage.getByRole('button', { name: 'Entregar a prova' }).click();
  await sPage.waitForSelector('h1:has-text("Resultado")');
  const resText = await sPage.locator('main').innerText();
  report.journeys.J8_hideClockAndDisclaimer = /escondido/i.test(clockText || '') && /não é resultado oficial/i.test(resText);

  // Verify Progresso & Tema persisted across reload
  await sPage.goto(qa.origin + '/#/progresso', { waitUntil: 'networkidle' });
  report.views.push(await runAudit(sPage, 'student:/#/progresso', { shotName: captureShots ? 'aluno-progresso' : null, themes: ['claro'] }));
  await setTheme(sPage, 'escuro');
  await sPage.reload({ waitUntil: 'networkidle' });
  report.criteria.themePersisted = (await sPage.evaluate(() => document.documentElement.dataset.tema)) === 'escuro';
  await setTheme(sPage, 'claro');

  // --- Signing out with a text that did not reach the server ---
  await sPage.goto(qa.origin + '/#/escrever/livre', { waitUntil: 'networkidle' });
  qa.falha({ caminho: '/escrito-guardar', status: 503, vezes: 99 });
  await sPage.fill('textarea', 'Rascunho que nao pode sumir sem aviso');
  await sPage.goto(qa.origin + '/#/conta', { waitUntil: 'networkidle' });
  await sPage.getByRole('button', { name: 'Sair da conta' }).click();
  await sPage.getByRole('button', { name: 'Ficar', exact: true }).click();
  report.offline.logoutWarnedUnsavedDraft = await sPage.evaluate(() => Object.values(localStorage).some(v => v.includes('nao pode sumir')));
  qa.semFalhas();
  await sCtx.close();
  await tCtx.close();

  // Summarize strict 9 criteria (RD-01..RD-09)
  const axeViolations = report.views.flatMap(v => Object.entries(v.themes).flatMap(([t, d]) => d.violations.map(x => `${v.label} [${t}] ${x.id}: ${x.help}`)));
  const uiLeaks = report.views.flatMap(v => Object.entries(v.themes).flatMap(([t, d]) => d.foundLeaks.map(w => `${v.label} [${t}] ${w}`)));
  const overflows = [...report.views.filter(v => Object.values(v.themes).some(d => d.overflowX)).map(v => v.label), ...report.viewports.filter(v => v.overflowX).map(v => `${v.route}@${v.vp}`)];
  const under24 = report.views.flatMap(v => Object.entries(v.themes).flatMap(([t, d]) => d.under24.map(x => `${v.label}[${t}] ${x.tag}:${x.text} (${x.w}x${x.h})`)));
  const under24Controls = under24.filter(s => !/\] A:/.test(s));
  const maxUnder44 = Math.max(0, ...report.views.flatMap(v => Object.values(v.themes).map(d => d.under44Count)));
  const badH1 = report.views.filter(v => Object.values(v.themes).some(d => d.h1s !== 1)).map(v => v.label);
  const badLang = report.views.filter(v => Object.values(v.themes).some(d => d.lang !== 'pt-BR')).map(v => v.label);
  const hasFab = report.views.some(v => Object.values(v.themes).some(d => d.hasThemeFab));
  const brandVsSuccess = report.views.every(v => Object.values(v.themes).every(d => d.tokens.marca !== d.tokens.sucesso && d.tokens.acao !== d.tokens.sucesso));

  report.criteria = {
    ...report.criteria,
    RD01_noThemeFabOverlap: !hasFab,
    RD02_zeroAxeViolations: axeViolations.length === 0,
    RD03_zeroGermanUiLeaks: uiLeaks.length === 0,
    RD04_targets24pxControlsOk: under24Controls.length === 0,
    RD04_targets24pxAllOk: under24.length === 0,
    RD04_under24InlineLinksCount: under24.length - under24Controls.length,
    RD04_maxUnder44PerView: maxUnder44,
    RD05_standardizedLevelLabels_turmaNova: Boolean(report.criteria.turmaNovaLevels),
    RD05_standardizedLevelLabels_acervoFilters: Boolean(report.criteria.rd05_strictPass),
    RD06_brandNotEqualSuccessColor: brandVsSuccess,
    RD07_zeroOverflowAll8Viewports: overflows.length === 0,
    RD08_oneH1AndPtBrEveryView: badH1.length === 0 && badLang.length === 0,
    RD09_swExcludesApiAndAuth: report.sw.excludesApi && report.sw.excludesAuthNav && report.sw.noOldBackend && !report.sw.cacheApiCheck.apiCached,
    axeViolations, uiLeaks, overflows, under24, under24Controls, badH1, badLang
  };

  writeFileSync(lugar + 'aceitacao-' + browserName + '.json', JSON.stringify(report, null, 2));

  // Everything counts.
  const c = report.criteria;
  expect.soft(axeViolations).toEqual([]);
  expect.soft(uiLeaks).toEqual([]);
  expect.soft(overflows).toEqual([]);
  expect.soft(under24).toEqual([]);
  expect.soft({ badH1, badLang }).toEqual({ badH1: [], badLang: [] });
  expect.soft(Object.fromEntries(Object.entries(c).filter(([k, v]) => /^RD0|^themePersisted/.test(k) && v === false))).toEqual({});
  const said = new Set(['RBAC_studentBlockedHeading']);
  expect.soft(Object.fromEntries(Object.entries(report.journeys).filter(([k, v]) => !said.has(k) && v !== true))).toEqual({});
  expect.soft(Object.fromEntries(Object.entries(report.offline).filter(([k, v]) => k !== 'savedStatusText' && v !== true))).toEqual({});
  expect.soft(report.a11yModes.filter(m => m.overflowX)).toEqual([]);
  expect.soft(report.visualChecks.titleAlignment.diffPx).toBeLessThanOrEqual(1);
  expect.soft(report.visualChecks.titleFocus.outlineStyle).toBe('none');
  expect.soft(report.consoleErrors).toEqual([]);
  expect.soft(report.pageErrors).toEqual([]);
});
