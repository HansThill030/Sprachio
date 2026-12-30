// Two things at once, answers that get lost, and people who leave in the middle: the races the audit asked about.
import { test, expect } from 'playwright/test';
import { comeca, SENHA, FOTO } from './servidor.mjs';

let qa, aluna, turma;
const A = 'corrida.a@example.test', P = 'corrida.p@example.test', TEXTO = 'Am Samstag bin ich mit meinen Freunden im Park gewesen.';
test.beforeAll(async () => {
  qa = await comeca();
  aluna = await qa.pessoa(A, 'Aluna Corrida');
  const prof = await qa.pessoa(P, 'Prof Corrida', 'teacher');
  turma = crypto.randomUUID();
  await qa.sql("INSERT INTO turmas(id,professor_id,nome,codigo,nivel) VALUES(?1,?2,'Turma Corrida','CRRD22','A2')", turma, prof).run();
  await qa.sql('INSERT INTO turma_membros(turma_id,user_id,joined_at) VALUES(?1,?2,?3)', turma, aluna, new Date().toISOString()).run();
});
test.afterAll(() => qa?.close());
test.beforeEach(async () => { qa.semFalhas(); await qa.sql('DELETE FROM escritos').run(); await qa.sql('DELETE FROM session').run(); });

async function entra(page, email = A) {
  await page.goto(qa.origin + '/login#/entrar');
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', SENHA);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u => !u.pathname.startsWith('/login') || u.hash.includes('segundo-passo'));
  await page.waitForSelector('h1');
}
const abre = async (page, rota, h1) => { await page.goto(qa.origin + '/#' + rota); await expect(page.locator('h1')).toHaveText(h1); };
const rascunhos = async () => (await qa.sql('SELECT chave FROM escritos').all()).results.map(r => r.chave);
const permite = page => page.evaluate(() => fetch('/api/v1/app/ia-guardar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"pratica":true,"fotos":true,"escola":false}' }).then(r => { if (!r.ok) throw new Error(r.status); }));
const botao = (page, name) => page.getByRole('button', { name, exact: true });

test('a text that was finished never comes back as a draft', async ({ page }) => {
  await page.clock.install();
  await entra(page);
  await abre(page, '/escrever/livre', 'Escrever livre');
  // the last save before leaving fails, and the next one is slow
  qa.falha({ caminho: '/escrito-guardar', status: 503 });
  qa.falha({ caminho: '/escrito-guardar', espera: 1200 });
  await page.fill('textarea', TEXTO);
  await botao(page, 'Terminar e conferir').click();
  await expect(page.locator('h1')).toHaveText('Autoavaliação');
  await botao(page, 'Guardar em Progresso').click();
  await expect(page.locator('h1')).toHaveText('Guardado');
  for (let i = 0; i < 5; i++) { await page.clock.runFor(10000); await page.waitForTimeout(300); } // the clocks that would send it again
  expect(await rascunhos()).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('texto:')))).toEqual([]);
});

test('what could not be sent when leaving goes up by itself later', async ({ page }) => {
  await page.clock.install();
  await entra(page);
  await abre(page, '/escrever/livre', 'Escrever livre');
  qa.falha({ caminho: '/escrito-guardar', status: 503 });
  await page.fill('textarea', TEXTO);
  await abre(page, '/praticar', 'Praticar');
  await expect.poll(async () => { await page.clock.runFor(10000); return rascunhos(); }).toEqual(['livre']);
});

test('cancelling the reading of photos sends no further page', async ({ page }) => {
  await entra(page);
  await permite(page);
  await abre(page, '/folha', 'Folha escrita à mão');
  await page.locator('input[type="file"]').last().setInputFiles([1, 2, 3].map(n => ({ name: n + '.png', mimeType: 'image/png', buffer: FOTO })));
  await page.waitForSelector('text=Página 3');
  qa.falha({ caminho: '/practice', espera: 900, vezes: 3 });
  await page.getByRole('link', { name: 'Ler com o programa' }).click();
  await page.waitForSelector('text=Lendo a página 1 de 3');
  await page.getByRole('link', { name: 'Cancelar' }).click();
  await page.waitForTimeout(3000);
  expect(qa.pedidos.filter(p => p.endsWith('/practice')).length).toBe(1);
  await expect(page.locator('h1')).toHaveText('Folha escrita à mão');
});

test('two taps on a card ask once', async ({ page }) => {
  const id = crypto.randomUUID();
  await qa.sql("INSERT INTO historico(id,created_at,user_id,niveau,textsorte,schwierigkeit,thema,texto_aluno,status,min_palavras,prova_min) VALUES(?1,?2,?3,'A2','x',0,'Simulado','Liebe Mia, danke.','simulado',40,45)", id, new Date().toISOString(), aluna).run();
  await entra(page);
  await abre(page, '/simulado-feito/' + id, 'Resultado');
  qa.falha({ caminho: '/pedir-retorno', espera: 700, vezes: 3 });
  const cartao = page.getByRole('button', { name: /Pedir retorno a Prof Corrida/ });
  await cartao.evaluate(b => { b.click(); b.click(); b.click(); });
  await expect(page.locator('h1')).toHaveText('Pedido enviado');
  expect(qa.pedidos.filter(p => p.endsWith('/pedir-retorno')).length).toBe(1);
});

test('signing out that the site did not confirm says so and keeps everything', async ({ page }) => {
  await entra(page);
  await abre(page, '/conta', 'Conta');
  qa.falha({ caminho: '/auth/logout', status: 503 });
  await botao(page, 'Sair da conta').click();
  await expect(page.locator('h1')).toHaveText('Você ainda não saiu');
  await botao(page, 'Tentar de novo').click();
  await page.waitForURL(u => u.pathname === '/login');
  expect((await qa.sql('SELECT count(*) n FROM session').first()).n).toBe(0);
});

test('leaving at the second step takes what this person had on the device', async ({ page }) => {
  await entra(page, P);
  await page.evaluate(async () => { const s = await (await fetch('/api/v1/auth/session')).json(); localStorage.setItem('sprachio:' + s.user.id + ':correcao:x', '{"valor":"segredo"}'); });
  await botao(page, 'Sair').click();
  await page.waitForURL(u => u.hash === '#/entrar' || u.hash === '');
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).filter(v => v.includes('segredo')).length).catch(() => 'still moving')).toBe(0);
});

test('words of a text and of the automatic answer stay words', async ({ page }) => {
  let disparou = false;
  page.on('dialog', d => { disparou = true; d.dismiss(); });
  await entra(page);
  await permite(page);
  await abre(page, '/escrever/livre', 'Escrever livre');
  const mau = '<img src=x onerror=alert(1)> Ich lerne Deutsch.';
  await page.fill('textarea', mau);
  await botao(page, 'Terminar e conferir').click();
  await botao(page, 'Guardar em Progresso').click();
  qa.falha({ caminho: '/practice', status: 200, corpo: { text: JSON.stringify({ erfuellung: mau, aufbau: '<script>alert(2)</script>', sprache: 'x', tipp: 'y', korrekturen: [{ original: 'Ich lerne', korrektur: '<b onclick=alert(3)>Ich</b>', erklaerung: mau }] }) } });
  await botao(page, 'Pedir sugestões automáticas').click();
  await page.waitForSelector('text=Podem ter erros');
  expect(await page.locator('main img, main script, main b[onclick]').count()).toBe(0);
  expect(disparou).toBe(false);
});

test('an address that does not exist has a page of its own', async ({ page }) => {
  const r = await page.goto(qa.origin + '/nada-aqui');
  expect(r.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Não achamos esta página');
  await page.getByRole('link', { name: 'Ir para o Início' }).click();
  await page.waitForURL(u => u.pathname === '/login');
});

test('a page that did not arrive whole still has a title and a way on', async ({ browser }) => {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/app/main.js', r => r.abort());
  await page.goto(qa.origin + '/login');
  await expect(page.locator('main h1')).toHaveText('A página não carregou inteira');
  await page.unroute('**/app/main.js');
  await page.getByRole('link', { name: 'Abrir de novo' }).click();
  await expect(page.locator('h1')).not.toHaveText('A página não carregou inteira');
  await page.close();
});
