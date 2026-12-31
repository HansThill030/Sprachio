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
test.beforeEach(async () => { qa.semFalhas(); for (const t of ['escritos', 'versoes']) await qa.sql('DELETE FROM ' + t).run(); await qa.sql('DELETE FROM session').run(); });

async function entra(page, email = A) {
  await page.goto(qa.origin + '/login#/entrar');
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', SENHA);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u => !u.pathname.startsWith('/login') || u.hash.includes('segundo-passo'));
  await page.waitForSelector('h1');
  if (page.url().includes('segundo-passo')) await page.waitForLoadState('networkidle'); // staff: this page loads twice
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
  await expect(page.getByText('Evolua a cada texto')).toBeVisible();
  expect(await page.evaluate(() => Object.values(localStorage).filter(v => v.includes('segredo')).length)).toBe(0);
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

/* ---------- Drafts: two tabs, lost answers, repeats ---------- */
const guardados = async () => [...(await qa.sql('SELECT texto FROM escritos').all()).results, ...(await qa.sql('SELECT texto FROM versoes').all()).results].map(x => x.texto).join('\n');

test('a tab that slept does not write over the other one unseen', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  await b.addInitScript(() => addEventListener('storage', e => e.stopImmediatePropagation(), true)); // what a sleeping tab does not hear
  await entra(a);
  await abre(a, '/escrever/livre', 'Escrever livre');
  await a.fill('textarea', 'Anfang.'); await a.waitForSelector('text=Guardado às');
  await abre(b, '/escrever/livre', 'Escrever livre');
  await a.fill('textarea', 'Anfang. Aus Fenster A.'); await a.waitForTimeout(6500);
  await b.locator('textarea').press('End'); await b.locator('textarea').pressSequentially(' Aus Fenster B.'); await b.waitForTimeout(6500);
  const aqui = await b.evaluate(() => Object.values(localStorage).join('\n')), tudo = await guardados() + aqui + await b.inputValue('textarea');
  expect(tudo).toContain('Aus Fenster A.'); expect(tudo).toContain('Aus Fenster B.');
});

test('a finished text sent twice leaves the newer draft alone', async ({ page }) => {
  await entra(page);
  await page.evaluate(async () => {
    const app = async (n, b) => { const r = await fetch('/api/v1/app/' + n, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(n + r.status); return r.json(); };
    const aparelho = crypto.randomUUID(), g = texto => app('escrito-guardar', { chave: 'livre', titulo: 'x', dados: {}, texto, aparelho });
    const { em } = await g('Alter Text.'), corpo = { id: crypto.randomUUID(), chave: 'livre', nivel: 'A2', tipo: 'x', titulo: 'x', texto: 'Alter Text.', aparelho, base: em };
    await app('pratica-guardar', corpo); await new Promise(r => setTimeout(r, 20)); await g('Ganz neuer Text.'); await app('pratica-guardar', corpo);
  });
  expect(await guardados()).toContain('Ganz neuer Text.');
});

test('an answer without a receipt is not called saved', async ({ page }) => {
  await entra(page);
  await abre(page, '/escrever/livre', 'Escrever livre');
  qa.falha({ caminho: '/escrito-guardar', status: 200, corpo: {}, vezes: 9 });
  await page.fill('textarea', 'Nie angekommen.'); await page.waitForTimeout(6500);
  await expect(page.locator('.ve-guardado')).not.toHaveText(/^Guardado às/);
});

test('a discard that did not reach the site says so', async ({ page }) => {
  await entra(page); await abre(page, '/simulados', 'Simulados');
  const id = (await page.locator('a[href^="#/simulado/"]').first().getAttribute('href')).split('/').pop();
  await page.evaluate(id => fetch('/api/v1/app/escrito-guardar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave: 'prova:' + id, titulo: 'x', dados: {}, texto: 'Meine Prüfung.' }) }), id);
  await abre(page, '/praticar', 'Praticar'); await abre(page, '/simulados', 'Simulados');
  qa.falha({ caminho: '/escrito-apagar', status: 503, vezes: 9 });
  await botao(page, 'Descartar esta prova').click(); await botao(page, 'Descartar').click();
  await expect(page.locator('main')).toContainText('O site não respondeu');
});

const escreve = (p, t) => p.evaluate(t => { const e = document.querySelector('textarea'); e.value += t; e.dispatchEvent(new Event('input')); }, t);
const deTodo = async p => await guardados() + '\n' + await p.evaluate(() => Object.values(localStorage).join('\n'));

test('two tabs without internet: neither text is lost', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  await b.addInitScript(() => addEventListener('storage', e => e.stopImmediatePropagation(), true));
  await entra(a); await abre(a, '/escrever/livre', 'Escrever livre'); await a.fill('textarea', 'Anfang.'); await a.waitForSelector('text=Guardado às'); await abre(b, '/escrever/livre', 'Escrever livre');
  await context.setOffline(true);
  await escreve(a, ' Aus Fenster A.'); await a.waitForTimeout(1000); await escreve(b, ' Aus Fenster B.'); await b.waitForTimeout(1000);
  const t = await deTodo(b); expect(t).toContain('Aus Fenster A.'); expect(t).toContain('Aus Fenster B.');
  await context.setOffline(false);
});
test('two tabs writing at the same moment: neither text is lost', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  await entra(a); await abre(a, '/escrever/livre', 'Escrever livre'); await a.fill('textarea', 'Anfang.'); await a.waitForSelector('text=Guardado às'); await abre(b, '/escrever/livre', 'Escrever livre');
  await Promise.all([escreve(a, ' Eins.'), escreve(b, ' Zwei.')]); await a.waitForTimeout(6500);
  const t = await deTodo(a); expect(t).toContain('Eins.'); expect(t).toContain('Zwei.');
});
test('a save whose answer got lost is not taken for another device', async ({ page }) => {
  await entra(page); await abre(page, '/escrever/livre', 'Escrever livre');
  await page.fill('textarea', 'Eins.'); await page.waitForSelector('text=Guardado às');
  qa.falha({ caminho: '/escrito-guardar', chega: true, status: 503 });
  await escreve(page, ' Zwei.'); await page.waitForSelector('text=/Guardado neste aparelho|Guardado só/');
  await escreve(page, ' Drei.');
  await expect.poll(async () => (await qa.sql('SELECT texto FROM escritos').first())?.texto, { timeout: 40000 }).toBe('Eins. Zwei. Drei.');
  await expect(page.getByText('Este texto também mudou em outro aparelho ou aba')).toHaveCount(0);
});
test('the same, after closing the page', async ({ page }) => {
  await entra(page); await abre(page, '/escrever/livre', 'Escrever livre');
  await page.fill('textarea', 'Eins.'); await page.waitForSelector('text=Guardado às');
  qa.falha({ caminho: '/escrito-guardar', chega: true, status: 503 }); qa.falha({ caminho: '/escrito-guardar', status: 503, vezes: 3 });
  await escreve(page, ' Zwei.'); await page.waitForSelector('text=/Guardado neste aparelho|Guardado só/');
  await escreve(page, ' Drei.'); await page.goto('about:blank'); qa.semFalhas(); await abre(page, '/escrever/livre', 'Escrever livre');
  await expect(page.locator('textarea')).toHaveValue('Eins. Zwei. Drei.'); await expect(page.getByText('Este texto também mudou em outro aparelho ou aba')).toHaveCount(0);
});
test('a text opened again without internet says when it has gone up', async ({ page, context }) => {
  await entra(page); await abre(page, '/escrever/livre', 'Escrever livre');
  await context.setOffline(true); await page.fill('textarea', 'Ohne Netz.'); await page.waitForSelector('text=Guardado neste aparelho');
  await botao(page, 'Sair e guardar').click(); await page.getByRole('link', { name: /Guardado neste aparelho/ }).first().click(); await page.waitForSelector('textarea');
  await context.setOffline(false); await page.waitForSelector('text=Guardado às', { timeout: 30000 });
  expect((await qa.sql('SELECT texto FROM escritos').first()).texto).toBe('Ohne Netz.');
});
test('a finished text whose last save failed leaves no older draft behind', async ({ page }) => {
  await entra(page); await abre(page, '/escrever/livre', 'Escrever livre');
  await page.fill('textarea', 'Eins.'); await page.waitForSelector('text=Guardado às');
  qa.falha({ caminho: '/escrito-guardar', status: 503 }); await escreve(page, ' Zwei.');
  await botao(page, 'Terminar e conferir').click(); await expect(page.locator('h1')).toHaveText('Autoavaliação'); await page.waitForTimeout(500);
  await botao(page, 'Guardar em Progresso').click(); await expect(page.locator('h1')).toHaveText('Guardado'); expect(await rascunhos()).toEqual([]);
});

test('remarks of a teacher whose answer got lost are not taken for another device', async ({ page }) => {
  const tarefa = crypto.randomUUID(), id = crypto.randomUUID(), em = new Date().toISOString(), prof = (await qa.sql("SELECT id FROM \"user\" WHERE email=?1", P).first()).id;
  await qa.sql("INSERT INTO aufgabas_turma(id,turma_id,niveau,aufgabenstellung,titulo,created_at) VALUES(?1,?2,'A2','Schreib.','Mein Tag',?3)", tarefa, turma, em).run();
  await qa.sql("INSERT INTO entregas_turma(id,tarefa_id,turma_id,aluno_id,texto,enviado_em) VALUES(?1,?2,?3,?4,?5,?6)", id, tarefa, turma, aluna, TEXTO, em).run();
  await entra(page, P); await page.waitForURL(/segundo-passo/); await qa.sql('UPDATE session SET aal=2 WHERE userId=?1', prof).run();
  await page.goto(qa.origin + '/#/correcao/' + id);
  const geral = page.getByLabel('Comentário geral'); await geral.fill('Eins.'); await page.waitForSelector('text=Guardado às');
  qa.falha({ caminho: '/correcao-guardar', chega: true, status: 503 }); await geral.fill('Eins. Zwei.'); await page.waitForSelector('text=Guardado só');
  await geral.fill('Eins. Zwei. Drei.'); await page.reload(); // closed and opened again before it went up
  await expect(page.getByLabel('Comentário geral')).toHaveValue('Eins. Zwei. Drei.'); await expect(page.getByText('Este texto também mudou em outro aparelho ou aba')).toHaveCount(0);
  await page.getByLabel('Comentário geral').blur();
  await expect.poll(async () => JSON.parse((await qa.sql('SELECT rascunho FROM correcoes WHERE entrega_id=?1', id).first()).rascunho).geral, { timeout: 40000 }).toBe('Eins. Zwei. Drei.');
  await expect(page.getByText('Este texto também mudou em outro aparelho ou aba')).toHaveCount(0);
});
test('a text delivered after a lost answer is not stopped', async ({ page }) => {
  const id = crypto.randomUUID();
  await qa.sql("INSERT INTO aufgabas_turma(id,turma_id,niveau,aufgabenstellung,titulo,created_at) VALUES(?1,?2,'A2','Schreib.','Mein Sonntag',?3)", id, turma, new Date().toISOString()).run();
  await entra(page); await abre(page, '/escrever/tarefa:' + id, 'Escrever');
  await page.fill('textarea', 'Eins.'); await page.waitForSelector('text=Guardado às');
  qa.falha({ caminho: '/escrito-guardar', chega: true, status: 503 }); await escreve(page, ' Zwei.'); await page.waitForSelector('text=Guardado só'); await escreve(page, ' Drei.');
  await botao(page, 'Conferir e entregar').click(); await expect(page.locator('h1')).toHaveText('Conferir e entregar'); await botao(page, 'Entregar').click();
  await expect(page.locator('h1')).toHaveText('Entregue'); expect((await qa.sql('SELECT texto FROM entregas_turma WHERE tarefa_id=?1', id).first()).texto).toBe('Eins. Zwei. Drei.'); expect(await rascunhos()).toEqual([]);
});
test('the level chosen in the profile is the one of the library', async ({ page }) => {
  await entra(page);
  const nivel = () => page.locator('[role=status]').filter({ hasText: 'enunciados para' }), escolhe = v => page.locator('input[type=radio][value=' + v + ']').first().check({ force: true });
  await abre(page, '/acervo', 'Acervo'); await escolhe('B1'); await expect(nivel()).toContainText('B1');
  await page.goto(qa.origin + '/#/conta/perfil'); await expect(page.locator('h1')).toHaveText('Perfil'); await escolhe('C1'); await botao(page, 'Guardar').first().click(); await expect(page.locator('h1')).toHaveText('Conta');
  await abre(page, '/acervo', 'Acervo'); await expect(nivel()).toContainText('C1');
});

/* ---------- Mock exams of a class ---------- */
async function provaDaTurma(titulo) {
  const id = crypto.randomUUID();
  await qa.sql("INSERT INTO aufgabas_turma(id,turma_id,niveau,aufgabenstellung,titulo,created_at,prova_min) VALUES(?1,?2,'A2','Schreib eine E-Mail.',?3,?4,45)", id, turma, titulo, new Date().toISOString()).run();
  return id;
}
async function comecaProva(page, id) {
  await page.goto(qa.origin + '/#/tarefa/' + id); await botao(page, 'Preparar').click(); await botao(page, 'Ler as instruções').click(); await botao(page, 'Começar a prova').click(); await page.waitForSelector('textarea');
}
test('a mock exam that changed on another device is delivered only after the person chooses', async ({ page, browser }) => {
  const id = await provaDaTurma('Simulado A'), lido = async () => (await qa.sql('SELECT texto FROM entregas_turma WHERE tarefa_id=?1', id).first())?.texto;
  await entra(page); await comecaProva(page, id); await page.fill('textarea', 'Am Handy.'); await page.waitForSelector('text=Guardado às');
  const b = await (await browser.newContext()).newPage(); await entra(b); await b.goto(qa.origin + '/#/escrever/prova:' + id); await expect(b.locator('textarea')).toHaveValue('Am Handy.');
  await b.fill('textarea', 'Am Handy. Und am Laptop.'); await b.waitForSelector('text=Guardado às'); await b.context().close();
  await botao(page, 'Conferir e entregar').click(); await botao(page, 'Entregar ao professor').click();
  await expect(page.getByText('Este texto também mudou em outro aparelho ou aba')).toBeVisible(); expect(await lido()).toBeUndefined();
  await botao(page, 'Conferir e entregar').click(); await expect(page.getByText('Este texto também mudou em outro aparelho ou aba')).toBeVisible(); // no way round the choice
  await botao(page, 'Usar o outro').click(); await expect(page.locator('textarea')).toHaveValue('Am Handy. Und am Laptop.');
  await botao(page, 'Conferir e entregar').click(); await botao(page, 'Entregar ao professor').click();
  await expect(page.locator('h1')).toHaveText('Simulado entregue'); expect(await lido()).toBe('Am Handy. Und am Laptop.'); expect(await rascunhos()).toEqual([]);
});
test('words written while the empty exam goes up are not taken for another device', async ({ page }) => {
  const id = await provaDaTurma('Simulado D'); await entra(page);
  qa.falha({ caminho: '/escrito-guardar', espera: 1500 }); await comecaProva(page, id);
  await page.evaluate(() => dispatchEvent(new Event('online'))); await page.waitForTimeout(200); await page.fill('textarea', 'Mein Text.');
  await page.waitForSelector('text=/Guardado às|também mudou/'); await expect(page.getByText('Este texto também mudou em outro aparelho ou aba')).toHaveCount(0);
  await expect.poll(async () => (await qa.sql('SELECT texto FROM escritos').first())?.texto).toBe('Mein Text.');
});
test('the clocks of a mock exam stop when it is delivered', async ({ page }) => {
  const id = await provaDaTurma('Simulado B'); await page.clock.install();
  await entra(page); await comecaProva(page, id); await page.fill('textarea', 'Fertig.');
  await botao(page, 'Conferir e entregar').click(); await botao(page, 'Entregar ao professor').click(); await expect(page.locator('h1')).toHaveText('Simulado entregue');
  const antes = qa.pedidos.filter(p => p.endsWith('/escrito-guardar')).length;
  for (let i = 0; i < 5; i++) { await page.clock.runFor(31000); await page.waitForTimeout(200); }
  expect(qa.pedidos.filter(p => p.endsWith('/escrito-guardar')).length).toBe(antes); expect(await rascunhos()).toEqual([]);
  await expect(page.locator('h1')).toHaveText('Simulado entregue');
});
test('when the time is over nothing more is written by itself', async ({ page }) => {
  const id = await provaDaTurma('Simulado C'); await page.clock.install();
  await entra(page); await comecaProva(page, id); await page.fill('textarea', 'Zu Ende.');
  await page.clock.runFor(46 * 60000); await expect(page.locator('h1')).toHaveText('O tempo acabou'); await page.waitForTimeout(500);
  const antes = qa.pedidos.filter(p => p.endsWith('/escrito-guardar')).length;
  for (let i = 0; i < 4; i++) { await page.clock.runFor(31000); await page.waitForTimeout(200); }
  expect(qa.pedidos.filter(p => p.endsWith('/escrito-guardar')).length).toBe(antes);
  await botao(page, 'Entregar ao professor').click(); await expect(page.locator('h1')).toHaveText('Simulado entregue');
});

test('the clock of an exam waits while the text is being handed in', async ({ page }) => {
  const id = await provaDaTurma('Simulado E'); await page.clock.install();
  await entra(page); await comecaProva(page, id); await page.fill('textarea', 'Fast fertig.'); await page.clock.runFor(6000); await page.waitForSelector('text=Guardado às'); await page.clock.runFor(44 * 60000 + 39000);
  await botao(page, 'Conferir e entregar').click();
  qa.falha({ caminho: '/entregar', espera: 4000 }); await botao(page, 'Entregar ao professor').click();
  await page.waitForTimeout(500); await page.clock.runFor(20000); // the time is over in the middle of it
  expect(await page.locator('h1').innerText()).toBe('Conferir e entregar'); await expect(page.locator('h1')).toHaveText('Simulado entregue', { timeout: 10000 });
  await page.clock.runFor(31000); await page.waitForTimeout(500); expect(await rascunhos()).toEqual([]);
});
test('a delivery that failed gives the clock back, with the time that passed', async ({ page }) => {
  const id = await provaDaTurma('Simulado F'); await page.clock.install();
  await entra(page); await comecaProva(page, id); await page.fill('textarea', 'Noch nicht.'); await page.clock.runFor(6000);
  await botao(page, 'Conferir e entregar').click(); qa.falha({ caminho: '/entregar', status: 503 }); await botao(page, 'Entregar ao professor').click(); await expect(page.getByText('O site não respondeu')).toBeVisible();
  await page.clock.runFor(46 * 60000); await expect(page.locator('h1')).toHaveText('O tempo acabou');
  await botao(page, 'Entregar ao professor').click(); await expect(page.locator('h1')).toHaveText('Simulado entregue');
});

/* ---------- Remarks from two devices ---------- */
const PONTOS = { conteudo: 2, estrutura: 2, vocabulario: 2, gramatica: 2 };
async function correcao(page, titulo) {
  const tarefa = crypto.randomUUID(), id = crypto.randomUUID(), em = new Date().toISOString(), prof = (await qa.sql('SELECT id FROM "user" WHERE email=?1', P).first()).id;
  await qa.sql("INSERT INTO aufgabas_turma(id,turma_id,niveau,aufgabenstellung,titulo,created_at) VALUES(?1,?2,'A2','Schreib.',?3,?4)", tarefa, turma, titulo, em).run();
  await qa.sql('INSERT INTO entregas_turma(id,tarefa_id,turma_id,aluno_id,texto,enviado_em) VALUES(?1,?2,?3,?4,?5,?6)', id, tarefa, turma, aluna, TEXTO, em).run();
  await entra(page, P); await page.waitForURL(/segundo-passo/); await qa.sql('UPDATE session SET aal=2 WHERE userId=?1', prof).run();
  await page.goto(qa.origin + '/#/correcao/' + id);
  for (const n of ['conteudo', 'estrutura', 'vocabulario', 'gramatica']) await page.locator('.ve-nota').nth(['conteudo', 'estrutura', 'vocabulario', 'gramatica'].indexOf(n)).locator('input[value="2"]').check({ force: true });
  await page.getByLabel('Comentário geral').fill('Am Handy.'); await page.waitForSelector('text=Guardado às');
  // The laptop of the same teacher goes on from what the phone has saved.
  const noLaptop = async geral => page.evaluate(async ([id, geral, pontos]) => {
    const app = async (n, b) => { const r = await fetch('/api/v1/app/' + n, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(n + r.status); return r.json(); };
    const e = await app('entrega', { id }); await app('correcao-guardar', { id, aparelho: 'laptop-0001', base: e.guardado_em, revisao: crypto.randomUUID(), correcao: { geral, pontos, notas: {}, frases: [] } });
  }, [id, geral, PONTOS]);
  return { id, noLaptop, publicada: async () => JSON.parse((await qa.sql('SELECT feedback FROM entregas_turma WHERE id=?1', id).first()).feedback)?.geral };
}
test('remarks that changed on another device are not published over unseen', async ({ page }) => {
  const c = await correcao(page, 'Zwei Geräte');
  await botao(page, 'Conferir e publicar').click(); await expect(page.locator('h1')).toHaveText('Conferir e publicar');
  await c.noLaptop('Am Laptop, viel länger.');
  await botao(page, 'Publicar').click();
  await expect(page.getByText('também mudou em outro aparelho ou aba')).toBeVisible(); expect(await c.publicada()).toBeUndefined();
  await botao(page, 'Conferir e publicar').click(); await expect(page.getByText('também mudou em outro aparelho ou aba')).toBeVisible(); // no way round the choice
  await botao(page, 'Juntar os dois').click(); await expect(page.getByLabel('Comentário geral')).toHaveValue(/Am Handy\.[\s\S]*Am Laptop, viel länger\./);
  await botao(page, 'Conferir e publicar').click(); await botao(page, 'Publicar').click(); await expect(page.locator('h1')).toHaveText('Publicado');
  expect(await c.publicada()).toContain('Am Laptop, viel länger.'); expect(await c.publicada()).toContain('Am Handy.'); expect((await qa.sql('SELECT count(*) n FROM correcoes WHERE entrega_id=?1', c.id).first()).n).toBe(0);
});
test('remarks saved late do not come back after publishing', async ({ page }) => {
  const c = await correcao(page, 'Später Stand');
  qa.falha({ caminho: '/correcao-guardar', status: 503 }); await page.getByLabel('Comentário geral').fill('Letzter Stand.'); await botao(page, 'Conferir e publicar').click(); await expect(page.locator('h1')).toHaveText('Conferir e publicar'); await page.waitForTimeout(500);
  await botao(page, 'Publicar').click(); await expect(page.locator('h1')).toHaveText('Publicado'); await page.waitForTimeout(500);
  expect(await c.publicada()).toBe('Letzter Stand.'); expect((await qa.sql('SELECT count(*) n FROM correcoes WHERE entrega_id=?1', c.id).first()).n).toBe(0);
});

/* ---------- Signing out without internet ---------- */
test('signing out without internet closes the account on this device', async ({ page, context }) => {
  await entra(page); await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15000 }).catch(() => {});
  await abre(page, '/escrever/livre', 'Escrever livre'); await page.fill('textarea', 'Geheimer Text.'); await page.waitForSelector('text=Guardado às'); await page.goto(qa.origin + '/#/conta'); await expect(page.locator('h1')).toHaveText('Conta');
  const outra = await context.newPage(), prova = await provaDaTurma('Simulado G'); await comecaProva(outra, prova); await outra.fill('textarea', 'Geheime Prüfung.'); await outra.waitForSelector('text=Guardado às');
  await context.setOffline(true); await botao(page, 'Sair da conta').click();
  await expect(page.getByText('Seus textos saíram deste aparelho')).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => !/aparencia|saida/.test(k)))).toEqual([]);
  await page.evaluate(() => { location.hash = '#/escrever/livre'; }); await page.waitForTimeout(600); await expect(page.getByText('Seus textos saíram deste aparelho')).toBeVisible(); await expect(page.locator('textarea')).toHaveCount(0);
  await expect(outra.getByText('Seus textos saíram deste aparelho')).toBeVisible(); await expect(outra.locator('textarea')).toHaveCount(0); await outra.waitForTimeout(500);
  expect(await outra.evaluate(() => Object.keys(localStorage).filter(k => !/aparencia|saida/.test(k)))).toEqual([]);
  expect((await qa.sql('SELECT count(*) n FROM session').first()).n).toBe(1);
  await context.setOffline(false); await expect(page.getByText('Evolua a cada texto')).toBeVisible({ timeout: 15000 });
  expect((await qa.sql('SELECT count(*) n FROM session').first()).n).toBe(0); expect(await page.evaluate(() => localStorage.getItem('sprachio:saida'))).toBeNull();
  await entra(page); await abre(page, '/escrever/livre', 'Escrever livre'); await expect(page.locator('textarea')).toHaveValue('Geheimer Text.'); // nothing was lost, and the next sign-in stays
});

/* ---------- What the audit of version 48 looked at ---------- */
const naMemoria = page => page.evaluate(() => Object.keys(localStorage).filter(k => /:(texto|tarefa|versao):/.test(k)).length);
const resta = page => page.evaluate(() => { const k = Object.keys(localStorage).find(k => k.includes(':texto:prova:')); return JSON.parse(localStorage.getItem(k)).dados.resta; });
test('opening an exam again gives no time back', async ({ page }) => {
  const id = await provaDaTurma('Simulado H'); await page.clock.install(); await entra(page); await comecaProva(page, id); await page.fill('textarea', 'Zeit.');
  for (let i = 0; i < 3; i++) { await page.clock.runFor(25000); await page.reload(); await page.waitForSelector('textarea'); }
  expect(await resta(page)).toBeLessThanOrEqual(45 * 60 - 74); await expect(page.locator('textarea')).toHaveValue('Zeit.');
});
test('an exam that the teacher gave back can be done again', async ({ page }) => {
  const id = await provaDaTurma('Simulado I'); await entra(page); await comecaProva(page, id); await page.fill('textarea', 'Erste Fassung.');
  await botao(page, 'Conferir e entregar').click(); await botao(page, 'Entregar ao professor').click(); await expect(page.locator('h1')).toHaveText('Simulado entregue');
  await qa.sql("UPDATE entregas_turma SET status='recusada',recado='Falta a despedida.' WHERE tarefa_id=?1", id).run();
  await page.goto(qa.origin + '/#/atividades'); await page.goto(qa.origin + '/#/tarefa/' + id); await expect(page.getByText('Falta a despedida.')).toBeVisible();
  await botao(page, 'Preparar').click(); await botao(page, 'Ler as instruções').click(); await botao(page, 'Começar a prova').click(); await expect(page.locator('textarea')).toHaveValue('Erste Fassung.');
  await page.fill('textarea', 'Erste Fassung. Viele Grüße'); await botao(page, 'Conferir e entregar').click(); await botao(page, 'Entregar ao professor').click(); await expect(page.locator('h1')).toHaveText('Simulado entregue');
  expect(await qa.sql('SELECT texto,status FROM entregas_turma WHERE tarefa_id=?1', id).first()).toEqual({ texto: 'Erste Fassung. Viele Grüße', status: 'enviada' });
});
test('a session that ended leaves on the device only what the site does not have', async ({ page }) => {
  await entra(page); await abre(page, '/escrever/livre', 'Escrever livre'); await page.fill('textarea', 'Schon oben.'); await page.waitForSelector('text=Guardado às');
  await page.goto(qa.origin + '/#/praticar'); await expect(page.locator('h1')).toHaveText('Praticar');
  await page.evaluate(() => { const k = Object.keys(localStorage).find(k => k.includes(':texto:')); localStorage.setItem(k.replace('livre', 'pratica:b1-handys'), JSON.stringify({ titulo: 'x', texto: 'Noch nicht oben.', dados: {}, falta: true })); });
  expect(await naMemoria(page)).toBe(2); await qa.sql('DELETE FROM session').run(); await page.reload(); await expect(page.getByText('Sua sessão terminou')).toBeVisible();
  expect(await naMemoria(page)).toBe(1); expect(await page.evaluate(() => JSON.stringify(localStorage))).toContain('Noch nicht oben.');
  await entra(page); await expect.poll(async () => (await rascunhos()).sort()).toEqual(['livre', 'pratica:b1-handys']);
});
test('signing out finishes also when the network never went away, only the internet', async ({ page }) => {
  await entra(page); await abre(page, '/conta', 'Conta'); qa.falha({ caminho: '/auth/logout', cai: true, vezes: 9 }); await botao(page, 'Sair da conta').click();
  await expect(page.getByText('Seus textos saíram deste aparelho')).toBeVisible(); qa.semFalhas();
  await expect(page.getByText('Evolua a cada texto')).toBeVisible({ timeout: 25000 }); expect((await qa.sql('SELECT count(*) n FROM session').first()).n).toBe(0);
});
test('two tabs that finish the same signing out do not open the account again', async ({ page, context }) => {
  await entra(page); await abre(page, '/conta', 'Conta'); const outra = await context.newPage(); await outra.goto(qa.origin + '/robots.txt');
  await page.evaluate(id => { localStorage.setItem('sprachio:saida', id); localStorage.removeItem('sprachio:eu'); }, aluna); qa.falha({ caminho: '/auth/session', espera: 1500 }); const volta = page.reload(); await page.waitForTimeout(700);
  await outra.evaluate(() => localStorage.removeItem('sprachio:saida')); await volta; // the other tab was faster
  await expect(page.getByText('Evolua a cada texto')).toBeVisible(); expect((await qa.sql('SELECT count(*) n FROM session').first()).n).toBe(0);
});
test('signing out without internet is remembered also when the device is full', async ({ page }) => {
  await entra(page); await abre(page, '/escrever/livre', 'Escrever livre'); await page.fill('textarea', 'Voll.'); await page.waitForSelector('text=Guardado às'); await page.goto(qa.origin + '/#/conta'); await expect(page.locator('h1')).toHaveText('Conta');
  await page.evaluate(() => { const id = JSON.parse(localStorage.getItem('sprachio:eu')).user.id; let n = 1 << 22, i = 0; while (n) try { localStorage.setItem('sprachio:' + id + ':versao:' + i++, 'x'.repeat(n)); } catch { n >>= 1; } });
  qa.falha({ caminho: '/auth/logout', cai: true, vezes: 9 }); await botao(page, 'Sair da conta').click(); await expect(page.getByText('Seus textos saíram deste aparelho')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('sprachio:saida'))).toBe(aluna);
});
test('an administrator gives the other one a new second step, and nothing else', async ({ page }) => {
  const eu = await qa.pessoa('adm.um@example.test', 'Adm Um', 'admin'), outro = await qa.pessoa('adm.dois@example.test', 'Adm Dois', 'admin');
  await qa.sql("INSERT INTO auth_totp(userId,secret,confirmed) VALUES(?1,'x',1)", outro).run();
  await entra(page, 'adm.um@example.test'); await page.waitForURL(/segundo-passo/); await qa.sql('UPDATE session SET aal=2 WHERE userId=?1', eu).run();
  await page.goto(qa.origin + '/#/conta-de/' + outro); await expect(page.locator('h1')).toHaveText('Adm Dois');
  await expect(page.locator('main').getByRole('link')).toHaveText(['Zerar o segundo passo']); await page.getByRole('link', { name: 'Zerar o segundo passo' }).click(); await expect(page.locator('h1')).toHaveText('Zerar o segundo passo');
  await page.goto(qa.origin + '/#/conta-de/' + eu); await expect(page.locator('h1')).toHaveText('Adm Um'); await expect(page.locator('main').getByRole('link')).toHaveCount(0);
});
test('going back after signing out shows nothing of the account', async ({ page }) => {
  await entra(page); await abre(page, '/conta', 'Conta');
  await page.evaluate(() => { localStorage.removeItem('sprachio:eu'); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
  await expect(page.locator('h1:has-text("Conta")')).toHaveCount(0);
});

test('an administrator proves that a warning reaches the owner, and never sees the address', async ({ page }) => {
  const eu = await qa.pessoa('adm.aviso@example.test', 'Adm Aviso', 'admin');
  await entra(page, 'adm.aviso@example.test', /segundo-passo/);
  await qa.sql("INSERT INTO auth_totp(userId,secret,confirmed) VALUES(?1,'x',1)", eu).run(); await qa.sql('UPDATE session SET aal=2 WHERE userId=?1', eu).run();
  await page.goto(qa.origin + '/#/registro'); const pede = page.getByRole('button', { name: 'Enviar um aviso de teste' }); await pede.click();
  await expect(page.getByText('O aviso saiu')).toBeVisible(); expect((await qa.carta('dono@example.test')).text).toContain('Isto é um teste. Nada está errado.');
  await pede.click(); await expect(page.getByText('Já houve um teste há pouco')).toBeVisible();
  await page.reload(); await expect(page.getByText('Pediu um aviso de teste')).toBeVisible(); await expect(page.locator('body')).not.toContainText('dono@example.test');
  if (process.env.FOTOS) await page.screenshot({ path: '/tmp/aviso.png', fullPage: true });
});
