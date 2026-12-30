// The published test site, only reading: no login, nothing written, the human check untouched. Speed is measured and printed.
import { test, expect } from 'playwright/test';

const STAGING = (process.env.STAGING_URL || 'https://sprach-cloudflare-staging.hanspro-030.workers.dev').replace(/\/$/, '');

async function measureNav(page, url, throttle = null) {
  const cdp = throttle ? await page.context().newCDPSession(page) : null;
  if (cdp && throttle) {
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: throttle.latencyMs,
      downloadThroughput: throttle.downKbps * 1024 / 8,
      uploadThroughput: throttle.upKbps * 1024 / 8
    });
  }
  await page.addInitScript(() => {
    window.__qaCls = 0;
    window.__qaLcp = null;
    try {
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.__qaCls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver(list => {
        const all = list.getEntries();
        if (all.length) window.__qaLcp = Math.round(all[all.length - 1].startTime);
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch { /* unsupported in browser */ }
  });

  const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 });
  await page.waitForTimeout(300);
  const metrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const res = performance.getEntriesByType('resource');
    const paints = Object.fromEntries(performance.getEntriesByType('paint').map(p => [p.name, Math.round(p.startTime)]));
    const byType = {};
    for (const r of res) {
      const k = r.initiatorType || 'other';
      byType[k] = (byType[k] || 0) + (r.transferSize || 0);
    }
    const fontFiles = res.filter(r => /\.(woff2?|ttf|otf)(\?|$)/i.test(r.name)).map(r => ({
      file: r.name.split('/').pop(),
      bytes: r.transferSize || 0,
      ms: Math.round(r.duration)
    }));
    return {
      status: 0,
      ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
      dclMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      loadMs: nav ? Math.round(nav.loadEventEnd) : null,
      fcpMs: paints['first-contentful-paint'] ?? null,
      lcpMs: window.__qaLcp ?? paints['first-contentful-paint'] ?? null,
      cls: Number((window.__qaCls || 0).toFixed(4)),
      requests: res.length + 1,
      transferBytes: res.reduce((a, r) => a + (r.transferSize || 0), 0) + (nav?.transferSize || 0),
      encodedBytes: res.reduce((a, r) => a + (r.encodedBodySize || 0), 0) + (nav?.encodedBodySize || 0),
      domNodes: document.querySelectorAll('*').length,
      jsHeapMb: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null,
      byType,
      fontFiles
    };
  });
  metrics.status = resp?.status() ?? null;
  if (cdp) await cdp.detach();
  return metrics;
}

test('Staging read-only audit: health, auth config, headers, unauth boundaries, SPA routes & CWV', async ({ browser, browserName, request }) => {
  const result = {
    staging: STAGING,
    browser: browserName,
    timestamp: new Date().toISOString(),
    endpoints: {},
    headers: {},
    routes: {},
    cwv: {},
    throttled: {},
    consoleErrors: [],
    pageErrors: [],
    failedRequests: []
  };

  // 1. Endpoint & security boundary checks (no credentials, read-only)
  const health = await request.get(`${STAGING}/api/health`);
  result.endpoints.health = { status: health.status(), body: await health.json().catch(() => null) };

  const cfg = await request.get(`${STAGING}/api/v1/auth/config`);
  result.endpoints.authConfig = { status: cfg.status(), body: await cfg.json().catch(() => null) };

  const unauthPractice = await request.post(`${STAGING}/api/v1/practice`, { data: { texto: 'Hallo' } });
  result.endpoints.unauthPractice = { status: unauthPractice.status() };

  const unauthApp = await request.post(`${STAGING}/api/v1/app/painel`, { data: {} });
  result.endpoints.unauthAppPainel = { status: unauthApp.status() };

  const unauthAdmin = await request.post(`${STAGING}/api/v1/admin/overview`, { data: {} });
  result.endpoints.unauthAdminOverview = { status: unauthAdmin.status() };

  const badOrigin = await request.post(`${STAGING}/api/v1/app/painel`, {
    headers: { Origin: 'https://evil.example' },
    data: {}
  });
  result.endpoints.badOrigin = { status: badOrigin.status() };

  const sw = await request.get(`${STAGING}/service-worker.js`);
  const swText = await sw.text();
  result.endpoints.serviceWorker = {
    status: sw.status(),
    bytes: swText.length,
    excludesApi: swText.includes("'/api/'"),
    excludesAuthPaths: /login|convite|reset-password|auth-callback/.test(swText),
    cacheControl: sw.headers()['cache-control'] || null
  };

  const manifest = await request.get(`${STAGING}/manifest.json`);
  result.endpoints.manifest = { status: manifest.status(), body: await manifest.json().catch(() => null) };

  const robots = await request.get(`${STAGING}/robots.txt`);
  result.endpoints.robots = { status: robots.status(), body: (await robots.text()).slice(0, 200) };

  const rootResp = await request.get(`${STAGING}/`);
  const rh = rootResp.headers();
  result.headers = {
    csp: rh['content-security-policy'] || null,
    hsts: rh['strict-transport-security'] || null,
    xFrameOptions: rh['x-frame-options'] || null,
    xContentTypeOptions: rh['x-content-type-options'] || null,
    referrerPolicy: rh['referrer-policy'] || null,
    permissionsPolicy: rh['permissions-policy'] || null,
    cacheControl: rh['cache-control'] || null,
    xRobotsTag: rh['x-robots-tag'] || null
  };
  const rootHtml = await rootResp.text();
  result.endpoints.rootHtml = {
    status: rootResp.status(),
    isNewSpa: rootHtml.includes('class="ve"') && rootHtml.includes('app/main.js'),
    hasPtBrLang: /<html[^>]+lang="pt-BR"/i.test(rootHtml),
    hasNoLegacySupabase: !/supabase|gemini-proxy/i.test(rootHtml)
  };

  const missingResp = await request.get(`${STAGING}/pagina-que-nao-existe-qa-check`);
  result.endpoints.notFound = { status: missingResp.status(), hasHtml: (missingResp.headers()['content-type'] || '').includes('text/html') };

  // 2. Live browser checks across public SPA routes + cold CWV
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  page.on('console', msg => { if (msg.type() === 'error') result.consoleErrors.push(msg.text().slice(0, 200)); });
  page.on('pageerror', err => result.pageErrors.push(String(err).slice(0, 200)));
  page.on('requestfailed', req => result.failedRequests.push(`${req.url()} :: ${req.failure()?.errorText}`));

  result.cwv.rootCold = await measureNav(page, `${STAGING}/`);
  await page.waitForSelector('h1', { timeout: 15_000 }).catch(() => {});

  for (const route of ['/', '/login', '/login#/entrar', '/login#/convite', '/login#/privacidade', '/login#/sessao', '/login#/recuperar']) {
    await page.goto(`${STAGING}${route}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForSelector('h1', { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(450);
    result.routes[route] = await page.evaluate(() => ({
      url: location.href,
      h1: document.querySelector('h1')?.textContent?.trim() || null,
      h1Count: document.querySelectorAll('h1').length,
      lang: document.documentElement.getAttribute('lang'),
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      hasTurnstile: !!document.querySelector('.cf-turnstile, iframe[src*="challenges.cloudflare.com"]'),
      hasVeClass: document.body.classList.contains('ve'),
      bodyTextLen: (document.body.innerText || '').trim().length
    }));
  }

  // Simulated 4G & 3G (Chromium CDP only — clearly labeled as SIMULATED)
  if (browserName === 'chromium') {
    const tCtx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tPage1 = await tCtx1.newPage();
    result.throttled.slow4g_simulated = await measureNav(tPage1, `${STAGING}/login`, { latencyMs: 150, downKbps: 1600, upKbps: 750 });
    await tCtx1.close();

    const tCtx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const tPage2 = await tCtx2.newPage();
    result.throttled.fast3g_mobile_simulated = await measureNav(tPage2, `${STAGING}/login`, { latencyMs: 562, downKbps: 1440, upKbps: 675 });
    await tCtx2.close();
  }

  await ctx.close();

  console.log(`STAGING_${browserName.toUpperCase()}_SUMMARY`, JSON.stringify({
    health: result.endpoints.health.status,
    authConfig: result.endpoints.authConfig.body,
    unauth: [result.endpoints.unauthPractice.status, result.endpoints.unauthAppPainel.status, result.endpoints.unauthAdminOverview.status, result.endpoints.badOrigin.status],
    isNewSpa: result.endpoints.rootHtml.isNewSpa,
    notFound: result.endpoints.notFound,
    cwv: result.cwv.rootCold,
    throttled: result.throttled,
    consoleErrors: result.consoleErrors.length,
    pageErrors: result.pageErrors.length
  }, null, 2));

  expect(result.endpoints.health.status).toBe(200);
  expect(result.endpoints.rootHtml.isNewSpa).toBe(true);
  expect(result.endpoints.rootHtml.hasPtBrLang).toBe(true);
  expect(result.endpoints.serviceWorker.excludesApi).toBe(true);
  expect([401, 403]).toContain(result.endpoints.unauthPractice.status);
  expect([401, 403]).toContain(result.endpoints.unauthAppPainel.status);
  expect([401, 403]).toContain(result.endpoints.unauthAdminOverview.status);
  expect([401, 403]).toContain(result.endpoints.badOrigin.status);
  expect(result.endpoints.notFound).toEqual({ status: 404, hasHtml: true });
  expect(result.pageErrors).toEqual([]);
  for (const [rota, x] of Object.entries(result.routes)) expect(x, rota).toMatchObject({ h1Count: 1, lang: 'pt-BR', overflowX: false });
  expect(result.cwv.rootCold.cls).toBeLessThan(0.05);
});
