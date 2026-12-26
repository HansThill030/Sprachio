// Turnstile on the published site. It never clicks or solves a challenge: it only records what the check decides.
// Usage: STAGING=<origin> node test/human.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.env.STAGING, body = human => JSON.stringify({ email: 'ninguem@example.test', password: 'errada-123', human });
const login = async human => { const r = await fetch(origin + '/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: body(human) }); return r.status + ' ' + (await r.json()).error; };
const config = await (await fetch(origin + '/api/v1/auth/config')).json();
const checks = { 'Turnstile is on': !!config.turnstile, 'no token is refused': await login() === '403 human_check_failed', 'invented token is refused': await login('XXXX.DUMMY.TOKEN') === '403 human_check_failed' };
const browser = await chromium.launch(), page = await browser.newPage(), problems = [];
page.on('console', m => { if (/Content Security Policy|Refused to/.test(m.text())) problems.push(m.text().slice(0, 200)); });
await page.goto(origin + '/login'); await page.click('#btnChooseLogin');
await page.fill('#inputEmail', 'ninguem@example.test'); await page.fill('#inputPassword', 'errada-123');
const answer = page.waitForResponse(r => r.url().endsWith('/auth/login'), { timeout: 45000 }).then(r => r.status(), () => 'no request');
await page.click('#btnSubmit');
const result = await answer;
checks['widget loads from Cloudflare'] = await page.evaluate(() => typeof window.turnstile === 'object') && page.frames().length + (result === 401 ? 1 : 0) > 1;
checks['no CSP violation'] = !problems.length;
for (const [name, ok] of Object.entries(checks)) console.log((ok ? 'PASS ' : 'FAIL ') + name);
console.log(problems.join('\n') + 'automated browser: ' + (result === 401 ? 'let through, password then checked (401)' : 'stopped by the check (' + result + ')') + ' | message: ' + await page.textContent('#authMsg'));
await browser.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
