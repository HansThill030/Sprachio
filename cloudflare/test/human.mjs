// Turnstile on the published site. It never clicks or solves a challenge: it only records what the check decides.
// Usage: STAGING=<origin> node test/human.mjs
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
const { chromium, webkit } = createRequire(import.meta.url)('playwright');
const origin = process.env.STAGING, body = human => JSON.stringify({ email: 'ninguem@example.test', password: 'errada-123', human });
const login = async human => { const r = await fetch(origin + '/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: body(human) }); return r.status + ' ' + (await r.json()).error; };
const config = await (await fetch(origin + '/api/v1/auth/config')).json();
const checks = { 'Turnstile is on': !!config.turnstile, 'no token is refused': await login() === '403 human_check_failed', 'invented token is refused': await login('XXXX.DUMMY.TOKEN') === '403 human_check_failed' };
// The published files are the ones built from the commit in the manifest.
const { commit, files } = await (await fetch('https://raw.githubusercontent.com/HansThill030/Sprachio/cloudflare-build/manifest.json')).json(), wrong = [];
for (const [file, hash] of Object.entries(files)) {
  if (!file.startsWith('assets/') || file === 'assets/_headers') continue;
  const r = await fetch(origin + file.slice(6).replace(/\/index\.html$/, '/').replace(/\.html$/, ''));
  if (createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex') !== hash) wrong.push(file);
}
checks[`published files match ${commit.slice(0, 7)} ${wrong}`] = !wrong.length;
checks['class requests exist and need a login'] = (await fetch(origin + '/api/v1/rpc/sprach_class_requests', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: '{}' })).status === 401;
for (const kind of [chromium, webkit]) {
const browser = await kind.launch(), page = await browser.newPage(), problems = [], name = kind.name() + ': ';
page.on('console', m => { if (/Content Security Policy|Refused to/.test(m.text())) problems.push(m.text().slice(0, 200)); });
await page.goto(origin + '/login#/entrar');
await page.getByLabel('E-mail', { exact: true }).fill('ninguem@example.test'); await page.getByLabel('Senha', { exact: true }).fill('errada-123');
const answer = page.waitForResponse(r => r.url().endsWith('/auth/login'), { timeout: 45000 }).then(r => r.status(), () => 'no request');
await page.locator('main').getByRole('button', { name: 'Entrar', exact: true }).click();
const result = await answer;
checks[name + 'widget loads from Cloudflare'] = await page.evaluate(() => typeof window.turnstile === 'object') && page.frames().length + (result === 401 ? 1 : 0) > 1;
checks[name + 'no CSP violation'] = !problems.length;
console.log(problems.join('\n') + name + 'automated browser: ' + (result === 401 ? 'let through, password then checked (401)' : 'stopped by the check (' + result + ')') + ' | message: ' + await page.locator('main [role=alert]').first().textContent({ timeout: 5000 }).catch(() => 'none'));
await browser.close();
}
for (const [name, ok] of Object.entries(checks)) console.log((ok ? 'PASS ' : 'FAIL ') + name);
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
