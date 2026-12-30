// The real Safari: macOS, or an iPhone/iPad simulator with DEVICE set. Plain WebDriver, no library.
import { spawn } from 'node:child_process';
import app from '../src/worker.mjs';
import { hashPassword, iso } from '../src/auth.mjs';
import { localD1, serve, AUTH_SECRET } from './local.mjs';

const device = process.env.DEVICE, PORT = device ? 4501 : 4500, PASS = 'Senha inventada 1', email = 'safari@example.test', ID = crypto.randomUUID(), DB = localD1(), results = [];
const check = (name, pass) => { results.push(!!pass); process.stdout.write((pass ? 'PASS ' : 'FAIL ') + name + '\n'); };
console.log = () => {};
const site = await serve(app, { DB, AUTH_SECRET, AI_PROVIDER: 'mock' });
await DB.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?3,?4,?1,1,?2,?2)').bind(email, iso(), ID, 'Safari Teste').run();
await DB.prepare("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES('a1',?3,'credential',?3,?1,?2,?2)").bind(await hashPassword(PASS), iso(), ID).run();
await DB.prepare("INSERT INTO perfis(user_id,nome,role) VALUES(?1,'Safari Teste','student')").bind(ID).run();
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
  const FIND = 'const b = [...document.querySelectorAll("main button, main a, main [role=switch], dialog[open] button")].filter(e => e.textContent.trim().startsWith(arguments[0])).pop();';
  const tap = async name => {
    await until(FIND + 'return !!b', name);
    if (device) return js(FIND + 'b.click()', name);
    await js(FIND + 'document.querySelector("[data-tap]")?.removeAttribute("data-tap"); b.setAttribute("data-tap", ""); b.scrollIntoView({ block: "center" })', name);
    await wd('POST', session + '/element/' + await el('[data-tap]') + '/click', {});
  };
  const title = text => until('return document.querySelector("#titulo")?.textContent.includes(arguments[0])', text), sees = text => until('return document.body.innerText.includes(arguments[0])', text);
  const zoom = () => js('return window.visualViewport ? visualViewport.scale : 1'), fits = () => js('return document.documentElement.scrollWidth <= innerWidth + 1');

  await go('/login#/entrar'); await title('Entrar');
  process.stdout.write('  ' + await js('return navigator.userAgent') + ' ' + await js('return innerWidth + "x" + innerHeight') + '\n');
  await type('[name=email]', email);
  check('typing does not zoom the page', Math.abs(await zoom() - 1) < 0.02);
  await type('[name=password]', PASS);
  await tap('Entrar'); await title('Olá, Safari');
  check('login', true);
  check('page fits the screen', await fits());
  check('own fonts are loaded', await js('return [...document.fonts].filter(f => f.status === "loaded").length > 0'));
  await go('/#/conta/privacidade'); await title('Privacidade e IA');
  await js('[...document.querySelectorAll("[role=switch]")].find(e => /Na minha prática/.test(e.closest("label").textContent)).click()');
  await until('return [...document.querySelectorAll("label")].some(l => /Na minha prática/.test(l.textContent) && /Ligado/.test(l.textContent))');
  const kept = async () => (await DB.prepare('SELECT practice_enabled FROM privacy_preferences WHERE user_id=?1').bind(ID).first())?.practice_enabled === 1;
  for (let i = 0; i < 20 && !await kept(); i++) await pause(250);
  check('a switch is saved', await kept());
  await go('/#/escrever/livre'); await title('Escrever livre');
  await type('textarea', 'Mein Hund ist lieb. Er spielt gern im Park.');
  check('writing does not zoom the page', Math.abs(await zoom() - 1) < 0.02);
  check('the writing page fits the screen', await fits());
  await tap('Terminar e conferir'); await tap('Guardar em Progresso'); await tap('Pedir sugestões automáticas'); await sees('Podem ter erros. Não é nota');
  check('text is saved and gets suggestions', true);
  await go('/#/progresso'); await title('Progresso'); await sees('Texto livre');
  check('progress shows the text', true);
  await pause(3000);
  const worker = await wd('POST', session + '/execute/async', { script: 'const done = arguments[0]; navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(r => done(!!(r && r.active))) : done(null)', args: [] });
  check('service worker is active', worker);
  site.down = true; const down = Date.now();
  await go('/#/escrever/livre').catch(() => {}); await wd('POST', session + '/refresh', {}).catch(() => {}); let offline = '';
  for (const end = Date.now() + 40000; Date.now() < end && !/internet|Escrever/i.test(offline); await pause(1000)) offline = await js('return document.body.innerText.trim()').catch(e => e.message); // six seconds of patience, then the copy; a slow simulator takes longer
  console.log('offline page after ' + Math.round((Date.now() - down) / 1000) + ' s');
  check('without connection a readable page: ' + JSON.stringify(offline.slice(0, 80)), /internet|Escrever/i.test(offline));
  site.down = false;
  await go('/#/progresso'); await wd('POST', session + '/refresh', {}); await sees('Texto livre');
  check('connection back, still signed in', true);
} catch (e) { check('finished: ' + e.message, false); }
if (session) await wd('DELETE', session).catch(() => {});
driver.kill(); site.close(); clearTimeout(timer);
process.stdout.write(results.filter(Boolean).length + '/' + results.length + '\n');
process.exit(results.length && results.every(Boolean) ? 0 : 1);
