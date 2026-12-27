// The real Safari: macOS, or an iPhone/iPad simulator with DEVICE set. Plain WebDriver, no library.
import { spawn } from 'node:child_process';
import app from '../src/worker.mjs';
import { localD1, serve, AUTH_SECRET } from './local.mjs';

const device = process.env.DEVICE, PORT = device ? 4501 : 4500, PASS = 'Teste-local-123', email = 'safari@example.test', mails = [], results = [];
const check = (name, pass) => { results.push(!!pass); process.stdout.write((pass ? 'PASS ' : 'FAIL ') + name + '\n'); };
console.log = () => {};
const site = await serve(app, { DB: localD1(), AUTH_SECRET, AI_PROVIDER: 'mock', MAIL_FROM: 't@example.test', EMAIL: { send: async m => { mails.push(m); } } });
const driver = spawn('safaridriver', ['-p', String(PORT)], { stdio: 'inherit' }), pause = ms => new Promise(r => setTimeout(r, ms));
const timer = setTimeout(() => { process.stdout.write('FAIL stuck\n'); driver.kill(); process.exit(1); }, 12 * 60e3);
const wd = async (method, path, body) => {
  const r = await fetch('http://localhost:' + PORT + path, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  const { value } = await r.json();
  if (!r.ok) throw new Error(path + ' ' + value?.error + ' ' + value?.message);
  return value;
};
let session;
try {
  await pause(2000);
  for (let i = 0; !session; i++) try {
    session = '/session/' + (await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari', ...(device ? { platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceType': device.startsWith('iPad') ? 'iPad' : 'iPhone' } : {}) } } })).sessionId;
  } catch (e) { if (i > 4) throw e; await pause(15000); }
  const go = path => wd('POST', session + '/url', { url: path.startsWith('http') ? path : site.origin + path });
  const js = (script, ...args) => wd('POST', session + '/execute/sync', { script, args });
  const until = async (script, ...args) => { for (let i = 0; i < 120; i++) { if (await js(script, ...args).catch(() => false)) return; await pause(500); } throw new Error('waited in vain for: ' + script + ' at ' + await js('return location.href + " " + document.body.innerText.slice(0,300)')); };
  const el = async css => Object.values(await wd('POST', session + '/element', { using: 'css selector', value: css }))[0];
  const type = async (css, text) => {
    const id = await el(css), value = () => js('return document.querySelector(arguments[0]).value', css);
    await js('document.querySelector(arguments[0]).scrollIntoView({block:"center"})', css);
    await wd('POST', session + '/element/' + id + '/value', { text });
    for (let i = 0; i < 6 && await value() !== text; i++) await pause(500);
    if (await value() === text) return;
    process.stdout.write('  keyboard wrote ' + JSON.stringify((await value()).slice(0, 40)) + ' in ' + css + ', value set by script\n');
    await js('const e = document.querySelector(arguments[0]); e.value = arguments[1]; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true }))', css, text);
  };
  // Taps and keys from the driver do not arrive in a simulator without a window, so the script clicks there.
  const click = async css => { if (device) return js('document.querySelector(arguments[0]).click()', css); await js('document.querySelector(arguments[0]).scrollIntoView({block:"center"})', css); await wd('POST', session + '/element/' + await el(css) + '/click', {}); };
  const zoom = () => js('return window.visualViewport ? visualViewport.scale : 1');

  await go('/login');
  process.stdout.write('  ' + await js('return navigator.userAgent') + ' ' + await js('return innerWidth + "x" + innerHeight') + '\n');
  await fetch(site.origin + '/api/v1/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: site.origin }, body: JSON.stringify({ email, password: PASS, name: 'Safari Teste' }) });
  for (let i = 0; !mails.length && i < 50; i++) await pause(100);
  await go(mails[0].text.match(/http\S+/)[0]);
  await until('return /Falta um passo/.test(document.querySelector("#authSub").textContent)');
  await type('#inputEmail', email);
  check('typing does not zoom the page', Math.abs(await zoom() - 1) < 0.02);
  await type('#inputPassword', PASS);
  await js('document.querySelector("#btnSubmit").click()');
  await until('return location.pathname === "/trainer-hub" && !!document.querySelector("#privacySettings input[type=checkbox]")');
  check('confirmation link and login', true);
  await js('localStorage.setItem("sprachio_onboarding_visto","1")');
  check('page fits the screen', await js('return document.documentElement.scrollWidth <= innerWidth + 1'));
  check('own fonts are loaded', await js('return [...document.fonts].filter(f => f.status === "loaded").length > 0'));
  await until('return /carregadas/.test(document.querySelector("#privacySettings").textContent)');
  await js('for (const b of document.querySelectorAll("#privacySettings input[type=checkbox]")) if (!b.checked) b.click(); [...document.querySelectorAll("#privacySettings button")].find(b => /Salvar prefer/.test(b.textContent)).click();');
  await pause(1500);
  await go('/freie-korrektur'); await until('return !!document.querySelector("#aufgabenstellung")');
  await type('#aufgabenstellung', 'Schreibe eine E-Mail.');
  await js('document.querySelector(".mode-tab[data-mode=text]").click()');
  await type('#textoDigitado', 'Hallo Anna, ich habe gestern ein Buch gekauft und es gefällt mir sehr. Kommst du morgen zu mir? Viele Grüße');
  check('writing does not zoom the page', Math.abs(await zoom() - 1) < 0.02);
  await until('return !document.querySelector("#btnKorrigieren").disabled'); await click('#btnKorrigieren');
  await until('return /salvo no histórico/.test(document.body.innerText)');
  check('text is corrected and saved', true);
  await go('/historico'); await until('return !!document.querySelector(".hist-card")');
  check('history shows the correction', true);
  await go('/trainer-hub'); await until('return document.readyState === "complete"'); await pause(3000);
  const worker = await wd('POST', session + '/execute/async', { script: 'const done = arguments[0]; navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(r => done(!!(r && r.active))) : done(null)', args: [] });
  check('service worker is active', worker);
  site.down = true;
  await go('/historico').catch(() => {}); await pause(3000);
  const offline = await js('return document.body.innerText.trim()').catch(e => e.message);
  check('without connection a readable page: ' + JSON.stringify(offline.slice(0, 80)), /conex|internet|sess|carregar/i.test(offline));
  site.down = false;
  await go('/historico'); await until('return !!document.querySelector(".hist-card")');
  check('connection back, still signed in', true);
} catch (e) { check('finished: ' + e.message, false); }
if (session) await wd('DELETE', session).catch(() => {});
driver.kill(); site.close(); clearTimeout(timer);
process.stdout.write(results.filter(Boolean).length + '/' + results.length + '\n');
process.exit(results.length && results.every(Boolean) ? 0 : 1);
