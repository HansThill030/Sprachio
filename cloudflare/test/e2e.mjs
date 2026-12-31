// The new screens in a real browser, against the local server:  node test/e2e.mjs   (ENGINE=firefox|webkit, DEVICE='Pixel 7')
// Everything goes through what a person sees: names of buttons and fields, never ids. People and texts are invented.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import app from '../src/worker.mjs';
import { hashPassword, totpCode, unbase32, iso } from '../src/auth.mjs';
import { localD1, serve, AUTH_SECRET } from './local.mjs';

const require = createRequire(import.meta.url), playwright = require(process.env.PLAYWRIGHT || 'playwright');
const engine = process.env.ENGINE || 'chromium', phone = process.env.DEVICE ? playwright.devices[process.env.DEVICE] : { viewport: { width: 390, height: 844 } }, desk = { viewport: { width: 1280, height: 800 } };
let axe = null;
try { axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { /* the accessibility run installs it */ }
const shots = new URL('../.local/', import.meta.url).pathname, write = process.stdout.write.bind(process.stdout);
mkdirSync(shots, { recursive: true });
console.log = () => {};
setTimeout(() => { write('FAIL stuck\n'); process.exit(1); }, 12 * 60e3).unref();
let lost = null; // the server does the work, but its answer never arrives
let forged = null;
const DB = localD1(), mails = [], problems = [], results = [], sql = (q, ...a) => DB.prepare(q).bind(...a), PASS = 'Senha inventada 1', NEW = 'Outra senha inventada 2';
const wrapped = { fetch: async (request, ...rest) => {
  const path = new URL(request.url).pathname;
  if (forged && path.endsWith(forged[0])) return Response.json(forged[1], { headers: { 'cache-control': 'no-store' } });
  const r = await app.fetch(request, ...rest);
  if (lost && path.endsWith(lost)) throw new Error('lost');
  return r;
} };
const site = await serve(wrapped, { DB, AUTH_SECRET, AI_PROVIDER: 'mock', MAIL_FROM: 't@example.test', EMAIL: { send: async m => { mails.push(m); } }, STORAGE: { put: async () => {}, delete: async () => {}, list: async () => ({ objects: [] }) } });
const browser = await playwright[engine].launch(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH, args: ['--no-sandbox'] } : {});
const check = (name, pass, detail) => { results.push(!!pass); write((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 400)) + '\n'); };
const mail = async (to, pattern) => { for (let i = 0; i < 80; i++) { const m = mails.filter(x => x.to === to && pattern.test(x.text)).pop(); if (m) return m.text.match(pattern)[1] || m.text.match(pattern)[0]; await new Promise(r => setTimeout(r, 100)); } throw new Error('no mail for ' + to); };
const code = async secret => { await sql('UPDATE auth_totp SET lastStep=0').run(); return totpCode(secret, Math.floor(Date.now() / 30000)); }; // a code counts once; the test does not wait for the next

async function device(options) {
  const context = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true, reducedMotion: 'reduce', ...options }), page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => { // remembers what reacts to a click, to ask later whether the keyboard gets there
    const add = EventTarget.prototype.addEventListener; window.clickable = new Set();
    EventTarget.prototype.addEventListener = function (type, ...rest) { if (type === 'click' && this instanceof Element) window.clickable.add(this); return add.call(this, type, ...rest); };
  });
  page.on('request', r => { const u = new URL(r.url()); if (u.origin !== site.origin && !['data:', 'blob:'].includes(u.protocol)) problems.push('external ' + r.url()); });
  page.on('console', m => { if (/Content.Security.Policy|Refused to/i.test(m.text())) problems.push('policy ' + m.text().slice(0, 200)); else if (m.type() === 'error' && !/Failed to load|ERR_|NetworkError|Load failed|access control checks|due to/i.test(m.text())) problems.push('console ' + m.text().slice(0, 200)); });
  page.on('pageerror', e => { if (!/Load failed|NetworkError|aborted/i.test(e.message)) problems.push('error ' + page.url() + ' ' + e.message.slice(0, 200)); });
  page.on('dialog', d => { problems.push('dialog ' + d.message()); d.dismiss(); });
  return Object.assign(page, {
    title: t => page.locator('#titulo', { hasText: t }).waitFor(),
    tap: (name, where = page.locator('main')) => where.getByRole('button', { name, exact: typeof name === 'string' }).or(where.getByRole('link', { name, exact: typeof name === 'string' })).first().click(),
    type: (label, text, where = page) => where.getByLabel(label, { exact: true }).fill(text),
    sees: text => page.getByText(text).first().waitFor(),
    menu: name => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name }).click(),
    ask: () => page.locator('dialog[open]'),
    at: hash => page.goto(site.origin + '/#' + hash)
  });
}
const text = p => p.locator('main').innerText();
const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
// Axe on a state that no address opens, in both themes.
const inspect = async (page, name) => {
  if (!axe) return;
  const was = page.viewportSize(), found = [];
  await page.setViewportSize({ width: was.width, height: 3000 });
  for (const colorScheme of ['dark', 'light']) { await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' }); await page.evaluate(axe + ';0'); for (const v of (await page.evaluate(only => axe.run(document, { runOnly: only }), RULES)).violations) found.push(colorScheme + ' ' + v.id + ' ' + v.nodes[0].html.slice(0, 120)); }
  await page.setViewportSize(was);
  check('axe finds nothing: ' + name, !found.length, found);
};
const steps = async (name, f) => { try { await f(); } catch (e) { check(name + ' (stopped)', false, String(e.message).split('\n').slice(0, 4).join(' ')); for (const c of browser.contexts()) for (const [i, p] of c.pages().entries()) await p.screenshot({ path: `${shots}stop-${results.length}-${browser.contexts().indexOf(c)}${i}.png` }).catch(() => {}); } };

/* ---------- The first administrator is made by the operator ---------- */
const boss = { id: crypto.randomUUID(), email: 'chefe@example.test' }, teacher = { email: 'weber@example.test' }, lena = { email: 'lena@example.test' }, ben = { email: 'ben@example.test' };
await sql('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)', boss.id, 'Chefe Exemplo', boss.email, iso()).run();
await sql("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES('a1',?1,'credential',?1,?2,?3,?3)", boss.id, await hashPassword(PASS), iso()).run();
await sql("INSERT INTO perfis(user_id,nome,role) VALUES(?1,'Chefe Exemplo','admin')", boss.id).run();
const A = await device(desk), T = await device(desk), L = await device(phone), B = await device(phone);
const secondStep = async (page, who) => {
  await page.title('Confirme que é você');
  await page.type('Código do e-mail', await mail(who.email, /\n(\d{6})\n/));
  await page.tap('Confirmar');
  await page.title('Ligar o autenticador');
  who.secret = unbase32((await page.locator('code').innerText()).replace(/\s/g, ''));
  await page.type('Código de 6 números', await code(who.secret));
  await page.tap('Confirmar e entrar');
};

await steps('entry', async () => {
  await A.goto(site.origin + '/');
  await A.sees('Escreva em alemão com calma');
  check('without a session the start is the open page', A.url().endsWith('/login'));
  await A.tap('Entrar'); await A.title('Entrar');
  await A.type('E-mail', boss.email); await A.type('Senha', 'errada-errada'); await A.tap('Entrar');
  await A.sees('E-mail ou senha não conferem');
  check('wrong password: the field is empty, the address stays', await A.getByLabel('Senha', { exact: true }).inputValue() === '' && await A.getByLabel('E-mail', { exact: true }).inputValue() === boss.email);
  await A.type('Senha', PASS); await A.tap('Entrar');
  check('the authenticator key comes as a picture and as text', await secondStep(A, boss).then(() => true));
  await A.title('Contas');
});
const invite = async (who, role) => { await A.menu('Convites'); await A.title('Convites'); await A.tap('Novo convite'); await A.title('Novo convite'); await A.type('E-mail', who.email); if (role) await A.getByRole('radio', { name: role }).check(); await A.tap('Enviar convite'); await A.sees('Enviado para ' + who.email); who.link = await mail(who.email, /https?:\S+convite#token=\w+/); };
if (engine === 'chromium') await steps('page that did not arrive', async () => {
  const page = await device(phone); let broken = true;
  await page.route('**/app/pecas.js', r => broken ? r.abort() : r.continue());
  await page.goto(site.origin + '/login'); await page.sees('A página não carregou inteira');
  broken = false; await page.getByRole('link', { name: 'Abrir de novo' }).click(); await page.sees('Escreva em alemão com calma');
  check('a page that did not arrive says so and opens again', true); await page.context().close();
});
await steps('invitations', async () => {
  await invite(teacher, /Professor/); await invite(lena); await invite(ben);
  await T.goto(teacher.link); await T.sees('Sua escola convidou você'); await T.tap('Criar minha conta');
  await T.type('Nome', 'Claudia Weber'); await T.type('Senha', PASS); await T.tap('Criar conta');
  await secondStep(T, teacher); await T.title('Olá, Claudia');
  check('a teacher starts with an empty place and one thing to do', /primeira turma/.test(await text(T)));
  await T.tap('Criar turma'); await T.type('Nome da turma', 'Turma Azul'); await T.tap('Criar turma'); await T.sees('A Turma Azul está pronta');
  lena.classCode = ben.classCode = await T.locator('.ve-codigo-turma').innerText();
  await L.goto(lena.link); await L.tap('Criar minha conta'); await L.title('Sua idade'); await L.tap('Continuar'); await L.sees('Escolha uma das duas');
  await L.getByRole('radio', { name: /menos de 18/ }).check(); await L.tap('Continuar'); await L.title('Falta a autorização');
  check('a minor without the guardian on record stops, and nothing is stored', !await sql('SELECT 1 x FROM "user" WHERE email=?1', lena.email).first());
  await A.menu('Convites'); await A.tap(lena.email); await A.tap('Registrar autorização'); await A.type('Quem conferiu, pela escola', 'Secretaria, Ana'); await A.type('Data da conferência', iso().slice(0, 10)); await A.type('Seu código de 6 números', await code(boss.secret)); await A.tap('Registrar'); await A.sees('autorização conferida em');
  await L.goto('about:blank'); await L.goto(lena.link); await L.tap('Criar minha conta'); await L.getByRole('radio', { name: /menos de 18/ }).check(); await L.tap('Continuar'); await L.title('Criar conta');
  await L.type('Nome', 'Lena Beispiel'); await L.type('Senha', 'kurz'); await L.tap('Criar conta'); await L.sees('Curto demais.');
  await L.type('Senha', PASS); await L.tap('Criar conta'); await L.title('Privacidade');
  check('three separate switches, all off', await L.getByRole('switch').count() === 3 && !(await L.getByRole('switch', { checked: true }).count()));
  await L.tap('Continuar'); await L.title('Entrar na turma'); await L.type('Código da turma', 'ZZZZZZ'); await L.tap('Pedir para entrar'); await L.sees('Restam 19 tentativas hoje.');
  await L.type('Código da turma', lena.classCode.toLowerCase()); await L.tap('Pedir para entrar'); await L.title('Pedido enviado'); await L.tap('Ir para o Início');
  await L.title('Olá, Lena'); await L.sees('Pedido enviado para a Turma Azul');
  await B.goto(ben.link); await B.tap('Criar minha conta'); await B.getByRole('radio', { name: /18 anos ou mais/ }).check(); await B.tap('Continuar'); await B.type('Nome', 'Ben Exemplo'); await B.type('Senha', PASS); await B.tap('Criar conta'); await B.tap('Continuar'); await B.type('Código da turma', ben.classCode); await B.tap('Pedir para entrar'); await B.tap('Ir para o Início');
  await T.at('/'); await T.title('Olá, Claudia'); await T.tap(/2 pedidos/); await T.title('Pedidos para entrar');
  await T.tap('Recusar Ben Exemplo'); await T.tap('Recusar', T.ask()); await T.sees('Você recusou o pedido de Ben Exemplo'); await T.tap('Desfazer'); await T.locator('main').getByText('Ben Exemplo').first().waitFor();
  await T.tap('Aceitar Ben Exemplo'); await T.sees('Ben Exemplo entrou na Turma Azul'); await T.tap('Aceitar Lena Beispiel'); await T.sees('Nenhum pedido agora');
  await T.at('/turmas'); await T.title('Turma Azul'); await T.getByRole('table').getByRole('link', { name: 'Ben Exemplo' }).waitFor();
  const tom = crypto.randomUUID(); await sql('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?2,\'Tom Test\',\'tom@example.test\',1,?1,?1)', iso(), tom).run(); await sql("INSERT INTO perfis(user_id,nome,role) VALUES(?1,'Tom Test','student')", tom).run(); await sql('INSERT INTO turma_pedidos(turma_id,user_id,created_at) SELECT id,?2,?1 FROM turmas', iso(), tom).run();
  await T.reload(); await T.sees('1 pedido para entrar'); await T.tap('Aceitar Tom Test'); await T.sees('Tom Test entrou na Turma Azul'); await T.getByRole('table').getByRole('link', { name: 'Tom Test' }).waitFor(); await T.tap('Desfazer'); await T.sees('1 pedido para entrar'); await T.tap('Recusar Tom Test'); await T.tap('Recusar', T.ask()); await T.getByText('1 pedido para entrar').waitFor({ state: 'detached' });
  check('requests are answered on the class page too', !await T.getByRole('link', { name: 'Tom Test' }).count()); await sql("DELETE FROM \"user\" WHERE id=?1", tom).run();
  check('a refused request can be undone, then accepted', (await sql('SELECT count(*) n FROM turma_membros').first()).n === 2);
});
await steps('activities', async () => {
  await T.at('/atividade-nova'); await T.title('Nova atividade');
  await T.type('Título', 'Leserbrief: Handys in der Schule'); await T.type('Enunciado', 'Schreib einen Leserbrief. Sag deine Meinung.'); await T.tap('Continuar com o meu texto');
  await T.type('Mínimo de palavras', '5'); await T.tap('Conferir'); await T.title('Conferir atividade');
  await T.goto('about:blank'); await T.at('/atividade-nova'); await T.title('Conferir atividade');
  check('a half-made activity survives closing the page', /Leserbrief/.test(await text(T)));
  await T.tap('Publicar para a turma'); await T.sees('A Turma Azul já pode ver');
  await T.tap('Criar outra'); await T.tap(/Buscar no acervo/); await T.type('Buscar no acervo', 'xyz'); await T.sees('Nada encontrado para “xyz”'); await T.tap('Limpar a busca'); await T.tap(/Einladung zum Geburtstag/); await T.tap('Conferir'); await T.tap('Publicar para a turma'); await T.sees('já pode ver');
  await T.tap('Criar outra'); await T.tap(/Usar um simulado/); await T.tap('Conferir'); await T.sees('Cada aluno começa quando quiser'); await T.tap('Publicar para a turma'); await T.sees('já pode ver');
  // Two classes: the teacher has to say which, and a class that is gone is asked again.
  await T.evaluate(async () => { await fetch('/api/v1/app/turma-criar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: crypto.randomUUID(), nome: 'Turma Verde', nivel: 'B1' }) }); });
  await T.at('/atividade-nova'); await T.reload(); await T.sees('Para qual turma?'); check('with two classes none is chosen for the teacher', await T.getByRole('radio', { checked: true }).count() === 0); await T.tap('Continuar'); await T.sees('Escolha uma turma.');
  await T.getByRole('radio', { name: /Turma Verde/ }).check(); await T.tap('Continuar'); await T.type('Título', 'Für Verde'); await T.type('Enunciado', 'Schreib etwas.'); await T.tap('Continuar com o meu texto'); check('the level follows the class', await T.getByRole('radio', { name: /DSD I \(B1\)/ }).isChecked()); await T.tap('Conferir'); await T.sees(/Turma Verde · /);
  await sql("UPDATE turmas SET arquivada_em=?1 WHERE nome='Turma Verde'", iso()).run(); await T.reload(); await T.title(/atividade/); check('an archived class is never kept as the target', !/Turma Verde/.test(await text(T))); await sql("DELETE FROM turmas WHERE nome='Turma Verde'").run(); await T.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.endsWith(':atividade-nova')) localStorage.removeItem(k); });
  await L.reload(); await L.title('Olá, Lena');
  check('the class sees the activities and a notice', /Próxima tarefa/.test(await text(L)) && await L.getByRole('link', { name: /Notificações, \d+ novas/ }).count() === 1);
});
const HOSTILE = '<img src=x onerror=alert(1)> Ich finde Handys gut, weil wir sprechen jeden Tag. Viele Grüße';
await steps('writing', async () => {
  await L.menu('Atividades'); await L.title('Atividades'); await L.tap(/Leserbrief: Handys/); await L.title('Tarefa'); await L.tap('Começar a escrever'); await L.title('Escrever');
  await L.type('Seu texto', 'Ich finde'); await L.sees(/Guardado às/);
  check('the browser is told not to correct the text', await L.getByLabel('Seu texto').getAttribute('spellcheck') === 'false' && await L.getByLabel('Seu texto').getAttribute('lang') === 'de');
  site.down = true;
  await L.type('Seu texto', HOSTILE); await L.locator('#titulo').click(); await L.sees('Sem internet. Pode continuar.');
  check('without internet the text stays on the device', await L.evaluate(t => Object.values(localStorage).some(v => v.includes(t)), 'weil wir sprechen'));
  site.down = false;
  await L.reload(); await L.title('Escrever');
  check('after a reload the newer local text wins', await L.getByLabel('Seu texto').inputValue() === HOSTILE);
  for (let i = 0; i < 100 && (await sql('SELECT texto FROM escritos').first())?.texto !== HOSTILE; i++) await L.waitForTimeout(200);
  check('it goes up by itself when the internet is back', (await sql('SELECT texto FROM escritos').first())?.texto === HOSTILE);
  const kept = (await sql('SELECT atualizado_em em FROM escritos').first()).em; await L.reload(); await L.title('Escrever'); await L.getByLabel('Seu texto').focus(); await L.locator('#titulo').click(); await L.at('/atividades'); await L.title('Atividades');
  check('opening a draft writes nothing', (await sql('SELECT atualizado_em em FROM escritos').first()).em === kept);
  // The same person on two devices, one of them without internet.
  const two = await device(desk); await two.goto(site.origin + '/login#/entrar'); await two.type('E-mail', lena.email); await two.type('Senha', PASS); await two.tap('Entrar'); await two.title('Olá, Lena');
  const place = L.url().includes('atividades') && '/escrever/' + encodeURIComponent((await sql('SELECT chave FROM escritos').first()).chave);
  await two.at(place); await two.title('Escrever'); await L.at(place); await L.title('Escrever');
  await two.type('Seu texto', 'Am Computer geschrieben.'); await two.locator('#titulo').click(); await two.sees(/Guardado às/);
  await L.type('Seu texto', HOSTILE + ' Lena'); await L.locator('#titulo').click(); await L.sees('Este texto também mudou em outro aparelho ou aba');
  check('two devices: the other text is not written over', (await sql('SELECT texto FROM escritos').first()).texto === 'Am Computer geschrieben.' && await L.getByLabel('Seu texto').inputValue() === HOSTILE + ' Lena');
  await L.reload(); await L.sees('Este texto também mudou em outro aparelho ou aba'); await L.getByRole('group', { name: 'Outro aparelho ou aba' }).getByText('Am Computer geschrieben.').waitFor();
  check('both texts stand side by side, with the difference marked and counted', await L.locator('.ve-versao mark').count() > 1 && /palavras só aqui/.test(await text(L)));
  await inspect(L, 'two versions of a text'); await L.tap('Conferir e entregar'); await L.sees('Este texto também mudou em outro aparelho ou aba');
  check('a conflict keeps the editor open with focus on the choice', L.url().endsWith('#' + place) && await L.evaluate(() => document.activeElement.textContent === 'Ficar com este'));
  await L.tap('Ficar com este'); await L.sees(/Guardado às/);
  check('and the person chooses, before delivering', (await sql('SELECT texto FROM escritos').first()).texto === HOSTILE + ' Lena'); await two.reload(); await two.title('Escrever');
  check('the other device then opens the chosen text', await two.getByLabel('Seu texto').inputValue() === HOSTILE + ' Lena'); await two.context().close();
  const field = L.getByLabel('Seu texto'), kept_ = L.locator('.ve-versoes'), open = async () => { await kept_.locator('summary').first().click(); await kept_.locator('li summary', { hasText: '3 palavras' }).first().click(); };
  await open(); await L.tap('Juntar com o texto de agora'); await L.waitForFunction(() => /Computer/.test(document.getElementById('texto').value));
  check('the text that was not chosen can be joined', (await field.inputValue()).includes('Ich finde Handys gut') && (await field.inputValue()).includes('Am Computer geschrieben.'), await field.inputValue());
  await open(); await inspect(L, 'kept versions'); await L.tap('Voltar a esta versão'); await L.waitForFunction(() => document.getElementById('texto').value === 'Am Computer geschrieben.');
  await L.reload(); await L.title('Escrever'); check('or brought back, and the joined one stays too', await field.inputValue() === 'Am Computer geschrieben.' && await kept_.locator('summary', { hasText: /Versões guardadas \(\d\)/ }).waitFor().then(() => true) && (await sql("SELECT count(*) n FROM versoes WHERE texto LIKE '%Handys gut%Computer%'").first()).n === 1);
  const tab2 = await L.context().newPage(); await tab2.goto(L.url()); await tab2.getByLabel('Seu texto').fill('Aus dem zweiten Tab.'); await L.waitForFunction(() => document.getElementById('texto').value === 'Aus dem zweiten Tab.'); await tab2.close();
  check('two tabs of one device show the same text', true);
  await L.type('Seu texto', HOSTILE); await L.locator('#titulo').click(); await L.sees(/Guardado às/);
  await L.tap('Conferir e entregar'); await L.title('Conferir e entregar');
  forged = ['/app/entregar', {}]; await L.tap('Entregar'); await L.sees('Não sabemos se chegou'); check('without a receipt nothing is called delivered', (await sql('SELECT count(*) n FROM entregas_turma').first()).n === 0); forged = null; await L.tap('Verificar a entrega'); await L.sees('Seu texto não chegou'); await L.tap('Ver meu texto'); await L.title('Escrever'); await L.tap('Conferir e entregar'); await L.title('Conferir e entregar');
  lost = '/app/entregar';
  await L.tap('Entregar'); await L.sees('Não sabemos se chegou'); lost = null; await L.tap('Verificar a entrega'); await L.sees('Seu texto chegou');
  check('a lost answer never delivers twice', (await sql('SELECT count(*) n FROM entregas_turma').first()).n === 1);
  await L.at('/atividades'); await L.tap(/Leserbrief: Handys/); await L.title('Meu texto'); await L.locator('.ve-versoes summary').first().waitFor(); check('after delivery the other versions can be read, not used', await L.getByRole('button', { name: 'Voltar a esta versão' }).count() === 0);
  check('the device keeps no copy after delivery', !await L.evaluate(t => Object.values(localStorage).some(v => v.includes(t)), 'weil wir sprechen'));
  await B.reload(); await B.menu('Atividades'); await B.tap(/Leserbrief: Handys/); await B.tap('Começar a escrever'); await B.type('Seu texto', 'Nein.'); await B.tap('Conferir e entregar'); await B.sees('4 palavras faltam para o mínimo'); await B.tap('Entregar'); await B.sees('Seu texto chegou');
});
const points = async (page, l) => { for (const [c, n] of Object.entries(l)) await page.getByRole('group', { name: c }).getByRole('radio', { name: String(n), exact: true }).check({ force: true }); };
await steps('feedback', async () => {
  await T.at('/correcoes'); await T.title('Correções'); await T.tap(/Lena Beispiel/); await T.title(/Correção: Lena/);
  check('hostile text is only text', await T.locator('main img').count() === 0 && (await T.locator('.ve-folha').innerText()).includes('<img src=x'));
  await T.getByRole('button', { name: /weil wir sprechen/ }).first().focus(); await T.keyboard.press('Enter');
  const d = T.ask(); await T.type('Trecho do texto', 'gibt es nicht', d); await T.type('Comentário', 'O verbo vai para o fim.', d); await T.tap('Guardar comentário', d); await d.getByText('Este trecho não está no texto. Copie igual.').waitFor();
  await T.type('Trecho do texto', 'wir sprechen jeden Tag', d); await T.type('O que é (opcional)', 'Lugar do verbo', d); await T.type('Melhor assim (opcional)', 'wir jeden Tag sprechen', d); await T.tap('Guardar comentário', d);
  await T.locator('.ve-margem').getByText('Lugar do verbo').waitFor();
  await T.getByRole('button', { name: 'Conferir e publicar' }).click({ force: true });
  check('without the four points nothing is published', (await T.locator('#titulo').innerText()).startsWith('Correção') && (await sql('SELECT count(*) n FROM ai_school_review_versions').first()).n === 0);
  await points(T, { Conteúdo: 3, Estrutura: 4, Vocabulário: 3, Gramática: 2 }); await T.type('Comentário geral', 'Sua opinião está clara.'); await T.locator('#titulo').click(); await T.sees(/Guardado às/);
  // Without internet, and the page closed: what was written goes up from any other page.
  site.down = true; await T.type('Comentário geral', 'Ohne Netz geschrieben.'); await T.locator('#titulo').click(); await T.sees(/Guardado neste aparelho/); await T.goto('about:blank'); site.down = false; await T.at('/turmas'); await T.title('Turma Azul');
  for (let i = 0; i < 50 && !/Ohne Netz/.test((await sql('SELECT rascunho FROM correcoes').first()).rascunho); i++) await T.waitForTimeout(100);
  check('remarks written without internet are not lost when the page closes', /Ohne Netz/.test((await sql('SELECT rascunho FROM correcoes').first()).rascunho));
  await T.at('/correcoes'); await T.tap(/Lena Beispiel/); await T.title(/Correção: Lena/); await sql("UPDATE correcoes SET aparelho='other-device',atualizado_em='2099-01-01T00:00:00.000Z',rascunho=json_set(rascunho,'$.geral','Vom anderen Gerät.')").run();
  await T.type('Comentário geral', 'Sua opinião está clara.'); await T.locator('#titulo').click(); await T.sees('Este texto também mudou em outro aparelho ou aba'); await T.getByRole('group', { name: 'Outro aparelho ou aba' }).getByText(/Vom anderen Gerät/).waitFor(); await inspect(T, 'remarks from two devices'); await T.tap('Juntar os dois');
  await T.waitForFunction(() => /clara\. Vom anderen Gerät/.test(document.querySelector('[name=geral]').value)); check('remarks of two devices are joined, points and sheet stay', await T.locator('.ve-margem li').count() === 1 && await T.getByRole('radio', { checked: true }).count() === 4);
  await T.type('Comentário geral', 'Sua opinião está clara.'); await T.locator('#titulo').click(); await T.sees(/Guardado às/);
  await T.reload(); await T.title(/Correção: Lena/);
  check('unfinished feedback is still there after a reload', await T.getByLabel('Comentário geral').inputValue() === 'Sua opinião está clara.' && await T.locator('.ve-margem li').count() === 1);
  await T.getByRole('button', { name: 'Conferir e publicar' }).click(); await T.title('Conferir e publicar'); site.down = true; await T.tap('Publicar'); await T.sees('O retorno não foi publicado'); site.down = false; await T.tap('Publicar'); await T.title('Publicado');
  await L.at('/'); await L.reload(); await L.title('Olá, Lena'); await L.tap(/Claudia Weber publicou/); await L.title('Retorno');
  check('the pupil sees strike, correction, number and margin', await L.locator('.ve-folha del').innerText() === 'wir sprechen jeden Tag' && await L.locator('.ve-folha ins').innerText() === 'wir jeden Tag sprechen' && /Lugar do verbo/.test(await L.locator('.ve-margem').innerText()) && /2 de 4/.test(await text(L)) && await L.locator('main img').count() === 0);
  await L.tap('Rever um erro'); await L.type('Sua frase', 'weil wir jeden Tag sprechen'); await L.tap('Comparar'); await L.sees('Compare'); await L.type('Significado', 'falamos todo dia'); await L.tap('Guardar'); await L.title('Vocabulário');
  await T.at('/correcoes'); await T.tap(/Ben Exemplo/); await T.tap('Devolver o texto'); await T.type('Recado para Ben Exemplo', 'Escreva mais uma frase.', T.ask()); await T.tap('Devolver', T.ask()); await T.sees('O texto voltou para Ben Exemplo');
  await B.at('/'); await B.reload(); await B.sees('Texto devolvido'); await B.tap('Ver o recado'); await B.sees('“Escreva mais uma frase.”'); await B.tap('Continuar a escrever');
  check('the returned text opens again with the message', await B.getByLabel('Seu texto').inputValue() === 'Nein.');
  await B.type('Seu texto', 'Nein. Ich brauche mein Handy in der Schule nicht.'); await B.tap('Conferir e entregar'); await B.tap('Entregar'); await B.sees('Seu texto chegou');
  await T.at('/turmas'); await T.title('Turma Azul'); await T.tap(/Alunos e código/); await T.tap(/Lena Beispiel/); await T.tap(/Leserbrief/); await T.title('Lena Beispiel'); await T.tap('Corrigir o retorno'); await T.type('Comentário geral', 'Muito bem. Versão corrigida.'); await T.getByRole('button', { name: 'Conferir e publicar' }).click(); await T.tap('Publicar a correção'); await T.sees('vai ver a versão nova');
  await L.menu('Atividades'); await L.sees('Versão nova'); await L.tap(/Leserbrief: Handys/); await L.sees('Muito bem. Versão corrigida.');
  check('a corrected version replaces the one before', !/Sua opinião está clara/.test(await text(L)));
  await T.menu('Análise'); await T.sees('Lugar do verbo'); check('the analysis shows errors and no names', !/Lena|Ben/.test(await text(T)));
});
await steps('practice', async () => {
  await L.menu('Praticar'); await L.title('Praticar'); await L.tap(/^Escrita Escolha/); await L.title('Acervo'); await L.tap(/Mein Wochenende/); await L.title('Enunciado'); await L.tap('Começar a escrever'); await L.type('Seu texto', 'Am Samstag war ich mit meinem Hund im Park.'); await L.tap('Terminar e conferir'); await L.title('Autoavaliação');
  await L.getByLabel('O verbo está no lugar certo').check(); await L.tap('Ver o que revisar'); await L.title('O que revisar'); await L.sees('Faltam 31 palavras'); await L.sees('A correção automática está desligada');
  check('practice works from start to end without automatic help', /Você marcou 1 de/.test(await text(L)));
  await L.at('/conta/privacidade'); await L.title('Privacidade e IA'); await L.getByRole('switch', { name: /Na minha prática/ }).click(); await L.locator('label', { hasText: 'Na minha prática' }).getByText('Ligado', { exact: true }).waitFor();
  await L.at('/escrever/livre'); await L.title('Escrever livre'); await L.type('Seu texto', 'Mein Hund ist lieb.'); await L.tap('Terminar e conferir'); await L.tap('Guardar em Progresso'); await L.tap('Pedir sugestões automáticas'); await L.sees('Sugestões automáticas');
  check('help is marked as automatic and never as a mark', /Podem ter erros. Não é nota/.test(await text(L)) && await L.locator('.ve-folha ins').innerText() === 'Hunde');
  await L.locator('summary', { hasText: 'Uma sugestão está errada' }).click(); await L.getByRole('checkbox', { name: /Hund → Hunde/ }).uncheck();
  check('a wrong suggestion leaves the sheet, the text stays', await L.locator('.ve-folha ins').count() === 0 && /Mein Hund ist lieb/.test(await L.locator('.ve-folha').innerText()));
  await L.at('/folha'); await L.title('Folha escrita à mão'); await L.locator('input[type=file]').last().setInputFiles({ name: 'folha.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP8z4APMOGVHbHSAEEsAROxCnMTAAAAAElFTkSuQmCC', 'base64') });
  await L.tap('Digitar olhando a folha'); await L.title('Digitar a folha'); await L.type('Seu texto', 'Vom Blatt geschrieben.'); await L.tap('Terminar e conferir'); await L.title('Autoavaliação');
  check('photos for typing never reach the server', (await sql("SELECT count(*) n FROM ai_reservations").first()).n === 1);
  await L.menu('Progresso'); await L.title('Progresso'); check('the texts are in the progress', /Mein Wochenende/.test(await text(L)) && /Lugar do verbo/.test(await text(L)));
});
await steps('mock exams', async () => {
  await L.at('/simulados'); await L.tap(/^Simulado IVA 2 \(A2\) 1 texto/); await L.title('Preparação'); await L.getByRole('radio', { name: /tempo extra/ }).check(); await L.tap('Ler as instruções'); await L.tap('Começar a prova'); await L.sees('Faltam 68 min');
  check('during an exam there is no menu and no help', await L.getByRole('navigation').count() === 0);
  await L.type('Seu texto', 'Liebe Mia, ich freue mich.'); await L.goBack(); await L.ask().getByText('Sair da prova?').waitFor(); await L.tap('Sair e guardar', L.ask()); await L.title('Simulados'); await L.sees('Você tem uma prova começada'); await L.tap('Continuar a prova');
  check('leaving stops the clock and keeps the text', await L.getByLabel('Seu texto').inputValue() === 'Liebe Mia, ich freue mich.' && /Faltam 6[78] min/.test(await text(L)));
  await L.tap('Conferir e entregar'); await L.sees('35 palavras faltam para o mínimo'); await L.tap('Entregar a prova'); await L.title('Resultado'); await L.sees('Isto não é resultado oficial'); await L.tap(/Pedir retorno a Claudia Weber/); await L.sees('Claudia Weber recebeu seu texto');
  await B.at('/atividades'); await B.title('Atividades'); check('classmates do not see it', (await B.getByRole('link', { name: /Simulado/ }).count()) === 1);
  await B.tap(/Simulado IVA 2/); await B.tap('Preparar'); await B.tap('Ler as instruções'); await B.tap('Começar a prova'); await B.type('Seu texto', 'Liebe Mia'); await B.locator('#titulo').click(); await B.sees(/Guardado às/);
  await B.evaluate(() => { addEventListener('visibilitychange', e => e.stopImmediatePropagation(), true); for (const k of Object.keys(localStorage)) if (k.includes(':texto:prova:')) { const v = JSON.parse(localStorage[k]); v.dados.resta = 302; v.em = new Date(Date.now() + 1000).toISOString(); localStorage[k] = JSON.stringify(v); } });
  await B.goto('about:blank'); await B.at('/atividades'); await B.tap(/Simulado IVA 2/); await B.tap('Continuar a prova');
  await B.sees('Faltam 5 minutos'); check('the warning comes at five minutes', true);
  await B.tap('Sair da prova'); await B.tap('Sair e guardar', B.ask()); await B.getByRole('link', { name: 'Continuar a prova' }).waitFor();
  await B.evaluate(() => { addEventListener('visibilitychange', e => e.stopImmediatePropagation(), true); for (const k of Object.keys(localStorage)) if (k.includes(':texto:prova:')) { const v = JSON.parse(localStorage[k]); v.dados.resta = 2; v.em = new Date(Date.now() + 1000).toISOString(); localStorage[k] = JSON.stringify(v); } });
  await B.goto('about:blank'); await B.at('/atividades'); await B.tap(/Simulado IVA 2/); await B.tap('Continuar a prova'); await B.title('O tempo acabou'); await B.tap('Entregar ao professor'); await B.title('Simulado entregue');
  await L.at('/simulados'); await L.tap(/^Simulado IVA 2 \(A2\) 1 texto/); await L.tap('Ler as instruções'); await L.tap('Começar a prova'); await L.type('Seu texto', 'Ohne Uhr'); await L.locator('#titulo').click(); await L.sees(/Guardado às/); await L.goto('about:blank'); await L.at('/simulados'); await L.title('Simulados');
  await L.evaluate(() => { addEventListener('visibilitychange', e => e.stopImmediatePropagation(), true); for (const k of Object.keys(localStorage)) if (k.includes(':texto:prova:')) { const v = JSON.parse(localStorage[k]); v.dados.resta = 2; v.em = new Date(Date.now() + 1000).toISOString(); localStorage[k] = JSON.stringify(v); } });
  await L.tap('Continuar a prova'); await L.title('O tempo acabou'); await L.tap('Terminar como prática, sem relógio'); await L.title('Simulado IVA 2'); await L.locator('.ve-relogio', { hasText: 'Sem relógio' }).waitFor(); await L.type('Seu texto', 'Ohne Uhr geht es weiter.'); await L.tap('Conferir e entregar'); await L.tap('Entregar a prova'); await L.title('Resultado');
  check('after the time the person can go on without a clock, and both texts stay', (await sql("SELECT count(*) n FROM historico WHERE texto_aluno LIKE 'Ohne Uhr%'").first()).n === 2 && !await sql("SELECT 1 FROM escritos WHERE chave LIKE 'prova:p-%'").first());
  check('when the time is over the text is kept and delivered', (await sql("SELECT texto FROM entregas_turma e JOIN aufgabas_turma k ON k.id=e.tarefa_id WHERE k.prova_min IS NOT NULL AND k.so_para IS NULL").first()).texto === 'Liebe Mia');
});
await steps('cards', async () => {
  await L.at('/cartao/novo'); await L.title('Novo cartão'); await L.type('Palavra em alemão', 'der Ausflug'); await L.type('O que quer dizer', 'o passeio'); await L.tap('Guardar cartão'); await L.sees('Cartão guardado');
  await sql("UPDATE vocabulario SET proxima_revisao='2026-01-01'").run();
  await L.at('/vocabulario'); await L.reload(); await L.tap('Rever agora'); await L.tap('Virar o cartão'); await L.tap('Lembrei'); await L.tap('Virar o cartão'); await L.tap('Não lembrei'); await L.title('Pronto por hoje'); check('review counts what was remembered', /1 lembrado. 1 volta logo/.test(await text(L)));
  await L.tap('Voltar ao vocabulário'); await L.tap(/der Ausflug/); await L.tap('Excluir o cartão'); await L.tap('Excluir', L.ask()); await L.sees('Cartão excluído'); check('a card is deleted only after asking', (await sql('SELECT count(*) n FROM vocabulario').first()).n === 1);
});
await steps('account', async () => {
  await L.at('/conta/aparencia'); await L.title('Aparência e leitura'); await L.getByRole('radio', { name: /^Escuro/ }).check(); await L.getByRole('switch', { name: /Letra maior/ }).click(); await L.reload(); await L.title('Aparência e leitura');
  check('theme and bigger letters stay after a reload', await L.evaluate(() => document.documentElement.dataset.tema === 'escuro' && getComputedStyle(document.documentElement).fontSize === '20px'));
  await L.getByRole('radio', { name: /Igual ao aparelho/ }).check(); await L.getByRole('switch', { name: /Letra maior/ }).click();
  const second = await device(phone); await second.goto(site.origin + '/login#/entrar'); await second.type('E-mail', lena.email); await second.type('Senha', PASS); await second.tap('Entrar'); await second.title('Olá, Lena');
  await L.at('/conta/seguranca'); await L.reload(); await L.sees('Outro lugar'); await L.type('Senha de agora', 'errada-errada'); await L.type('Senha nova', NEW); await L.tap('Trocar a senha'); await L.sees('Não é a senha de agora.'); await L.type('Senha de agora', PASS); await L.tap('Trocar a senha'); await L.sees('Senha trocada');
  await second.reload(); await second.sees('Entre de novo'); check('changing the password closes the other places', true); await second.context().close();
  await L.at('/conta/dados'); await L.title('Meus dados'); const [file] = await Promise.all([L.waitForEvent('download'), L.tap('Baixar meus dados')]), data = JSON.parse(readFileSync(await file.path(), 'utf8'));
  check('the download has the own work and no secret', data.entregas_turma.length === 2 && data.vocabulario.length === 1 && !/pbkdf2|"token"/.test(JSON.stringify(data)));
  await T.at('/praticar'); await T.reload(); await T.sees('Esta parte não é sua'); check('pages of another role say so', true); await T.at('/gibtsnicht'); await T.title('Não achamos esta página');
  await L.at('/conta/dados'); await L.reload(); await L.title('Meus dados'); await L.tap('Quero excluir'); await L.type('Digite EXCLUIR para confirmar', 'sim'); await L.tap('Pedir a exclusão'); await L.sees('Escreva EXCLUIR.'); await L.type('Digite EXCLUIR para confirmar', 'EXCLUIR'); await L.tap('Pedir a exclusão'); await L.title('Exclusão pedida');
});

/* ---------- Accessibility and width, while everybody still has something to show ---------- */
const PAGES = [[() => L, ['/', '/atividades', '/praticar', '/acervo', '/enunciado/b1-handys', '/escrever/pratica%3Aa2-tier', '/simulados', '/simulado/p-a2-1', '/vocabulario', '/cartao/novo', '/progresso', '/avisos', '/conta', '/conta/perfil', '/conta/privacidade', '/conta/seguranca', '/conta/aparencia', '/conta/dados', '/conta/turmas', '/folha', '/politica']], [() => T, ['/', '/correcoes', '/turmas', '/atividade-nova', '/turma-nova', '/analise', '/avisos', '/conta/seguranca']], [() => A, ['/', '/convites', '/convites/novo', '/turmas', '/pedidos', '/registro']]];
const settle = page => page.waitForFunction(() => document.querySelector('#titulo') && document.querySelector('#titulo').textContent !== 'Carregando');
await steps('accessibility', async () => {
  const wide = [], bad = [], unreachable = [], extra = { T: [], A: [] };
  extra.T.push('/correcao/' + (await sql("SELECT id FROM entregas_turma WHERE status='enviada'").first()).id, '/correcao/' + (await sql("SELECT id FROM entregas_turma WHERE status='corrigida_professora'").first()).id, '/atividade/' + (await sql('SELECT id FROM aufgabas_turma WHERE so_para IS NULL').first()).id);
  extra.A.push('/conta-de/' + (await sql('SELECT user_id id FROM perfis WHERE role=\'teacher\'').first()).id, '/turmas/' + (await sql('SELECT id FROM turmas').first()).id);
  PAGES[0][1].push('/retorno/' + (await sql("SELECT tarefa_id id FROM entregas_turma WHERE status='corrigida_professora'").first()).id); PAGES[1][1].push(...extra.T); PAGES[2][1].push(...extra.A);
  for (const [who, paths] of PAGES) {
    const page = who(), was = page.viewportSize(), adminPage = page === A;
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      for (const path of paths) {
        if (!process.env.DEVICE && !adminPage) await page.setViewportSize({ width: 320, height: 640 }); // 1280 px at 400 %
        await page.goto('about:blank'); await page.at(path); await settle(page); await page.waitForTimeout(150);
        if (!adminPage && await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) wide.push(path);
        unreachable.push(...(await page.evaluate(() => [...window.clickable].filter(e => e.isConnected && e.getClientRects().length && !e.matches('a[href],button,input,select,textarea,summary,label') && e.tabIndex < 0).map(e => e.outerHTML.slice(0, 100)))).map(x => path + ' ' + x));
        if (was) await page.setViewportSize({ width: was.width, height: 3000 }); // all of the page at once: what lies under the bottom menu only waits to be scrolled
        if (axe) { await page.evaluate(axe + ';0'); const r = await page.evaluate(only => axe.run(document, { runOnly: only }), RULES); for (const v of r.violations) bad.push(scheme + ' ' + path + ' ' + v.id + ' ' + v.nodes[0].html.slice(0, 120)); }
      }
    }
  }
  for (const p of [L, T, A]) await p.setViewportSize(p === L ? phone.viewport : desk.viewport);
  check('no sideways scrolling at 320 px', !wide.length, wide);
  check('whatever reacts to a click is reached by the keyboard', !unreachable.length, unreachable);
  if (axe) check('axe finds nothing on ' + PAGES.reduce((n, p) => n + p[1].length, 0) + ' pages in both themes', !bad.length, bad.slice(0, 12)); else write('SKIP axe-core is not installed\n');
  if (engine === 'chromium' && !process.env.DEVICE) {
    await L.at('/'); await L.reload(); await L.title('Olá, Lena'); await L.evaluate(() => document.activeElement.blur()); await L.keyboard.press('Tab');
    check('the first stop of the keyboard skips to the content', await L.evaluate(() => document.activeElement.textContent) === 'Pular para o conteúdo'); await L.keyboard.press('Enter'); check('and it works', await L.evaluate(() => document.activeElement.id) === 'conteudo');
    await L.menu('Praticar'); await L.title('Praticar'); check('a new page puts the focus on its title', await L.evaluate(() => document.activeElement.id) === 'titulo');
  }
});
await steps('administration', async () => {
  await A.menu('Turmas'); await A.tap('Turma Azul'); await A.tap('Arquivar a turma'); await A.type('Seu código de 6 números', '000000'); await A.tap('Arquivar'); await A.sees('Este código não vale'); check('a wrong code changes nothing', !(await sql('SELECT arquivada_em FROM turmas').first()).arquivada_em);
  await A.tap('Cancelar'); await A.menu('Contas'); await A.type('Buscar por nome ou e-mail', 'ben'); await A.sees('1 de 1 conta'); await A.tap('Ben Exemplo'); await A.tap('Suspender a conta'); await A.type('Motivo', 'Teste'); await A.type('Seu código de 6 números', await code(boss.secret)); await A.tap('Suspender'); await A.sees('Nada foi apagado');
  await B.goto('about:blank'); await B.at('/progresso'); await B.sees('Entre de novo'); check('a suspended person is out at once', true);
  await A.tap('Reativar a conta'); await A.type('Seu código de 6 números', await code(boss.secret)); await A.tap('Reativar'); await A.sees('Ativa');
  await A.menu('Pedidos'); await A.tap('Lena Beispiel'); await A.type('Digite EXCLUIR para confirmar', 'EXCLUIR'); await A.type('Seu código de 6 números', await code(boss.secret)); await A.tap('Excluir a conta'); await A.sees('Faltam itens');
  for (const c of await A.locator('main').getByRole('checkbox').all()) await c.check(); await A.type('Seu código de 6 números', await code(boss.secret)); await A.tap('Excluir a conta'); await A.sees('A conta foi excluída');
  check('the account and its texts are gone', !await sql('SELECT 1 x FROM "user" WHERE email=?1', lena.email).first() && (await sql('SELECT count(*) n FROM historico').first()).n === 0 && !await sql('SELECT 1 x FROM convites WHERE email=?1', lena.email).first());
  await A.menu('Registro'); await A.sees('Suspendeu a conta'); check('the record names no erased person', !/Lena/.test(await text(A)));
  await A.setViewportSize({ width: 390, height: 844 }); await A.sees('Use um computador'); check('administration asks for a wide screen', true); await A.setViewportSize(desk.viewport);
});
await steps('another person in the same browser', async () => {
  const one = await device(desk), enter = async (p, who, name) => { await p.goto(site.origin + '/login#/entrar'); await p.type('E-mail', who.email); await p.type('Senha', PASS); await p.tap('Entrar'); await p.title(name); };
  await enter(one, ben, 'Olá, Ben'); await one.at('/escrever/livre'); await one.title('Escrever livre'); await one.type('Seu texto', 'Geheimer Text von Ben');
  await sql('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(\'mia\',\'Mia Muster\',\'mia@example.test\',1,?1,?1)', iso()).run(); await sql("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES('a2','mia','credential','mia',?1,?2,?2)", await hashPassword(PASS), iso()).run(); await sql("INSERT INTO perfis(user_id,nome,role) VALUES('mia','Mia Muster','student')").run();
  // Signed in as Mia by the server only: this page still thinks it is Ben's.
  const swap = email => one.evaluate(async p => (await fetch('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) })).status, { email, password: PASS }), r = await swap('mia@example.test');
  await one.locator('#titulo').click(); await one.title('Olá, Mia');
  check('what one person wrote never goes up as somebody else', r === 200 && !await sql("SELECT 1 x FROM escritos WHERE user_id='mia'").first() && !/Geheimer/.test(await text(one)), r);
  await swap(ben.email); await one.reload(); await one.title('Olá, Ben'); await one.at('/escrever/livre'); await one.title('Escrever livre');
  check('and waits on the device for its author', await one.getByLabel('Seu texto').inputValue() === 'Geheimer Text von Ben');
  const tab = await one.context().newPage(); await tab.goto(site.origin + '/#/conta'); await tab.getByRole('button', { name: 'Sair da conta' }).click(); await one.sees('Entre de novo');
  check('signing out in one tab closes the other', !/Geheimer/.test(await text(one))); await one.context().close();
});
await steps('leaving', async () => {
  await T.at('/'); await T.reload(); await T.title('Olá, Claudia');
  if (engine === 'chromium' && !process.env.DEVICE) { await T.waitForFunction(() => navigator.serviceWorker?.controller); site.down = true; await T.reload(); await T.sees('Sem internet'); check('the site opens without internet and says so', true); site.down = false; await T.reload(); await T.title('Olá, Claudia'); }
  await T.at('/conta'); await T.title('Conta');
  forged = ['/auth/logout', {}];
  try {
    await T.tap('Sair da conta'); await T.sees('A conta pode continuar aberta');
    check('a response without a logout receipt does not remove local data', await T.evaluate(() => !!localStorage.getItem('sprachio:eu')));
  } finally { forged = null; }
  await T.tap('Tentar de novo'); await T.sees('Escreva em alemão com calma');

  check('signing out leaves nothing of the person on the device', await T.evaluate(() => Object.keys(localStorage).filter(k => k !== 'sprachio:aparencia').length) === 0);
  await T.goto(site.origin + '/#/correcoes'); await T.sees('Escreva em alemão com calma'); check('and closes the pages', true);
  // The second step: the page believes the session, not the answer to the code.
  const enter = async () => { await T.goto(site.origin + '/login#/entrar'); await T.reload(); await T.type('E-mail', teacher.email); await T.type('Senha', PASS); await T.tap('Entrar'); await T.title('Segundo passo'); await T.type('Código de 6 números', await code(teacher.secret)); };
  forged = ['/auth/totp-verify', { aal: 2 }]; await enter(); await T.tap('Entrar'); await T.sees('A entrada não foi confirmada'); check('without a confirmed session the second step does not end', await T.locator('#titulo').innerText() === 'Segundo passo'); forged = null;
  lost = '/auth/totp-verify'; await T.type('Código de 6 números', await code(teacher.secret)); await T.tap('Entrar'); await T.sees('Entre de novo'); lost = null; check('a lost answer leads back to the door, never inside', true);
});
check('no call outside the site, no policy breach, no error in the console', !problems.length, [...new Set(problems)].slice(0, 8));
await browser.close(); site.close();
write(results.filter(Boolean).length + '/' + results.length + ' ' + engine + ' ' + (process.env.DEVICE || '') + '\n');
process.exit(results.every(Boolean) ? 0 : 1);
