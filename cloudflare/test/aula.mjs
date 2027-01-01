// node cloudflare/test/aula.mjs — the routes behind the new screens, on a fresh local database. People are invented.
import app from '../src/worker.mjs';
import { hashPassword, totpCode, unbase32, iso, cleanup } from '../src/auth.mjs';
import { localD1, AUTH_SECRET } from './local.mjs';

const log = console.log, origin = 'https://sprach.test', PASS = 'Senha-inventada-1', DB = localD1(), mails = [], jobs = [], results = [];
console.log = () => {};
const base = { DB, AUTH_SECRET, AI_PROVIDER: 'mock', MAIL_FROM: 't@example.test', EMAIL: { send: async m => { mails.push(m); } }, STORAGE: { put: async () => {}, delete: async () => {}, list: async () => ({ objects: [] }) } };
let env = base;
const ok = (name, pass, detail) => { results.push(!!pass); if (!pass) log('FAIL', name, JSON.stringify(detail)?.slice(0, 400) || ''); };
const sql = (q, ...a) => DB.prepare(q).bind(...a), uid = () => crypto.randomUUID();
async function call(who, path, body) {
  const res = await app.fetch(new Request(origin + '/api/v1/' + path, { method: path === 'export' ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...(who?.cookie ? { Cookie: who.cookie } : {}), ...(who?.page ? { 'X-Conta': who.page } : {}) }, body: path === 'export' ? undefined : JSON.stringify(body || {}) }), env, { waitUntil: p => jobs.push(p) });
  const set = res.headers.getSetCookie().pop();
  if (who && set) who.cookie = set.split(';')[0];
  return { status: res.status, data: await res.json(), error: null };
}
const on = (who, name, body) => call(who, 'app/' + name, body);
const hash = await hashPassword(PASS);
async function person(name, role = 'student') {
  const p = { id: uid(), name, email: name.toLowerCase() + '@example.test' };
  await sql('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)', p.id, name, p.email, iso()).run();
  await sql("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?1,?2,'credential',?2,?3,?4,?4)", uid(), p.id, hash, iso()).run();
  await sql('INSERT INTO perfis(user_id,nome,role) VALUES(?1,?2,?3)', p.id, name, role).run();
  await call(p, 'auth/login', { email: p.email, password: PASS });
  if (role !== 'student') {
    await call(p, 'auth/totp-enroll', {});
    await Promise.all(jobs);
    const e = await call(p, 'auth/totp-enroll', { mailCode: mails.filter(m => m.to === p.email).pop().text.match(/\n(\d{6})\n/)[1] });
    p.secret = unbase32(e.data.secret);
    p.now = () => totpCode(p.secret, Math.floor(Date.now() / 30000));
    p.code = async () => { await sql('UPDATE auth_totp SET lastStep=0 WHERE userId=?1', p.id).run(); return p.now(); }; // a code counts once; the test does not wait for the next
    ok('staff cannot use the routes before the second factor', (await on(p, 'painel')).status === 403);
    await call(p, 'auth/totp-verify', { code: await p.code() });
  }
  return p;
}
const lena = await person('Lena'), ben = await person('Ben'), weber = await person('Weber', 'teacher'), rui = await person('Rui', 'teacher'), chefe = await person('Chefe', 'admin');
let r;

/* classes and requests */
const azul = { id: uid(), nome: 'Turma Azul', nivel: 'A2' };
azul.codigo = (await on(weber, 'turma-criar', azul)).data.codigo;
ok('a class gets a code', /^[A-Z2-9]{6}$/.test(azul.codigo));
ok('creating the same class again gives the same code', (await on(weber, 'turma-criar', azul)).data.codigo === azul.codigo);
ok('pupils create no class', (await on(lena, 'turma-criar', { ...azul, id: uid() })).status === 403);
r = await on(lena, 'turma-pedir', { codigo: 'ZZZZZZ' });
ok('a wrong code says how many tries are left', r.data.estado === 'unavailable' && r.data.restam === 19, r.data);
ok('small letters work too', (await on(lena, 'turma-pedir', { codigo: azul.codigo.toLowerCase() })).data.estado === 'requested');
ok('the pupil sees the request', (await on(lena, 'painel')).data.pedidos.length === 1);
ok('the teacher is told once', (await on(weber, 'avisos')).data.filter(x => x.tipo === 'pedido').length === 1);
ok('a request can be taken back', (await on(lena, 'turma-cancelar', { turma: azul.id })).data.estado === 'cancelado' && (await on(lena, 'painel')).data.pedidos.length === 0);
for (const p of [lena, ben]) await on(p, 'turma-pedir', { codigo: azul.codigo });
ok('another teacher sees nothing of the class', (await on(rui, 'turma', { id: azul.id })).status === 404 && (await on(rui, 'responder', { turma: azul.id, aluno: lena.id, aceitar: true })).status === 404);
ok('requests carry name and address', (await on(weber, 'turma', { id: azul.id })).data.pedidos.some(x => x.nome === 'Lena' && x.email === lena.email));
ok('refusing tells the pupil', (await on(weber, 'responder', { turma: azul.id, aluno: ben.id, aceitar: false })).status === 200 && (await on(ben, 'painel')).data.recusas.length === 1);
ok('undoing a refusal brings the request back and removes the notice', (await on(weber, 'desfazer', { turma: azul.id, aluno: ben.id, acao: 'recusar' })).status === 200 && (await on(ben, 'painel')).data.pedidos.length === 1 && (await on(ben, 'painel')).data.recusas.length === 0);
ok('undo works once', (await on(weber, 'desfazer', { turma: azul.id, aluno: ben.id, acao: 'recusar' })).status === 409);
for (const p of [lena, ben]) await on(weber, 'responder', { turma: azul.id, aluno: p.id, aceitar: true });
{ // a notice of another class is not this undo's business
  const outra = { id: uid(), nome: 'Turma Lua', nivel: 'A2' }; outra.codigo = (await on(rui, 'turma-criar', outra)).data.codigo;
  await on(ben, 'turma-pedir', { codigo: outra.codigo }); await on(rui, 'responder', { turma: outra.id, aluno: ben.id, aceitar: false });
  await on(weber, 'desfazer', { turma: azul.id, aluno: lena.id, acao: 'aceitar' }); await on(weber, 'responder', { turma: azul.id, aluno: lena.id, aceitar: true });
  await on(weber, 'desfazer', { turma: azul.id, aluno: ben.id, acao: 'aceitar' }); await on(weber, 'responder', { turma: azul.id, aluno: ben.id, aceitar: true });
  const entrou = async () => (await on(ben, 'avisos')).data.filter(x => x.tipo === 'aceito').map(x => x.titulo).join();
  ok('an undo takes back only the notice of its own class', (await on(ben, 'painel')).data.recusas.length === 1);
  await on(ben, 'turma-pedir', { codigo: outra.codigo }); await on(rui, 'responder', { turma: outra.id, aluno: ben.id, aceitar: true }); await on(weber, 'desfazer', { turma: azul.id, aluno: ben.id, acao: 'aceitar' });
  ok('also when both classes said yes', await entrou() === 'Você entrou na Turma Lua', await entrou());
  await on(weber, 'responder', { turma: azul.id, aluno: ben.id, aceitar: true });
  await sql('DELETE FROM turmas WHERE id=?1', outra.id).run(); await on(ben, 'recusas-vistas', {});
}
ok('undoing an acceptance takes the pupil out again', (await on(weber, 'desfazer', { turma: azul.id, aluno: ben.id, acao: 'aceitar' })).status === 200 && (await on(ben, 'painel')).data.turmas.length === 0 && (await on(ben, 'painel')).data.pedidos.length === 1);
await on(weber, 'responder', { turma: azul.id, aluno: ben.id, aceitar: true });
ok('nobody is put into a class through undo', (await on(rui, 'desfazer', { turma: azul.id, aluno: lena.id, acao: 'tirar' })).status === 404 && (await on(weber, 'desfazer', { turma: azul.id, aluno: chefe.id, acao: 'tirar' })).status === 409);
await on(weber, 'aluno-tirar', { turma: azul.id, aluno: ben.id });
const aceitos = (await sql("SELECT count(*) n FROM avisos WHERE user_id=?1 AND tipo='aceito'", ben.id).first()).n;
ok('undoing a removal', (await on(weber, 'desfazer', { turma: azul.id, aluno: ben.id, acao: 'tirar' })).status === 200 && (await on(ben, 'painel')).data.turmas.length === 1 && (await sql("SELECT count(*) n FROM avisos WHERE user_id=?1 AND tipo='aceito'", ben.id).first()).n === aceitos && aceitos > 0);
await on(weber, 'aluno-tirar', { turma: azul.id, aluno: ben.id });
await sql('UPDATE audit_logs SET created_at=?1 WHERE target_user_id=?2', iso(Date.now() - 700000), ben.id).run();
ok('after ten minutes the removal stands', (await on(weber, 'desfazer', { turma: azul.id, aluno: ben.id, acao: 'tirar' })).status === 409);
await sql('DELETE FROM turma_bloqueios').run(); await on(ben, 'turma-pedir', { codigo: azul.codigo }); await on(weber, 'responder', { turma: azul.id, aluno: ben.id, aceitar: true });
{ // the pupil left again by himself: nothing to take back, and the notice stays
  const quantos = async () => (await sql("SELECT count(*) n FROM avisos WHERE user_id=?1 AND tipo='aceito'", ben.id).first()).n, antes = await quantos();
  await on(ben, 'turma-sair', { turma: azul.id });
  ok('an undo that came too late removes no notice', (await on(weber, 'desfazer', { turma: azul.id, aluno: ben.id, acao: 'aceitar' })).status === 409 && await quantos() === antes);
  await on(ben, 'turma-pedir', { codigo: azul.codigo }); await on(weber, 'responder', { turma: azul.id, aluno: ben.id, aceitar: true });
}
{ // a notice that came in after the list was on screen
  const l = (await on(ben, 'avisos')).data, depois = iso(Date.parse(l[0].criado_em) + 1000);
  await sql("INSERT INTO avisos(id,user_id,tipo,titulo,texto,rota,criado_em) VALUES(?1,?2,'conta','Depois','','#/',?3)", uid(), ben.id, depois).run();
  const v = (await on(ben, 'avisos-vistos', { ate: l[0].criado_em })).data, agora = (await on(ben, 'avisos')).data;
  ok('only the notices on the page count as seen', v.novos === 1 && agora.filter(x => !x.visto_em).map(x => x.titulo).join() === 'Depois' && (await on(ben, 'avisos-vistos')).data.novos === 0, [v, agora]);
  await sql("DELETE FROM avisos WHERE titulo='Depois'").run();
}

/* activities */
const T = { id: uid(), turma: azul.id, titulo: 'Leserbrief', nivel: 'A2', enunciado: 'Schreib einen Leserbrief.', prazo: iso(Date.now() + 3600000), min_palavras: 40, aceita_atraso: false };
ok('activity is published once', (await on(weber, 'atividade-criar', T)).data.nova === true && (await on(weber, 'atividade-criar', T)).data.nova === false && (await on(lena, 'avisos')).data.filter(x => x.tipo === 'tarefa').length === 1);
ok('a deadline in the past is refused', (await on(weber, 'atividade-criar', { ...T, id: uid(), prazo: iso(Date.now() - 1000) })).data.error === 'deadline_past');
ok('another teacher cannot publish here', (await on(rui, 'atividade-criar', { ...T, id: uid() })).status === 404 && (await on(rui, 'atividade', { id: T.id })).status === 404 && (await on(rui, 'atividade-apagar', { id: T.id })).status === 404);
ok('the pupil sees the task with its rules', (r = (await on(lena, 'tarefa', { id: T.id })).data).min_palavras === 40 && r.titulo === 'Leserbrief' && r.professor === 'Weber', r);
ok('the prompt can change before the first text', (await on(weber, 'atividade-texto', { id: T.id, titulo: 'Leserbrief: Handys', enunciado: 'Neu.' })).status === 200);
ok('moving the deadline tells the class, saving the same one does not', (await on(weber, 'atividade-prazo', { id: T.id, prazo: iso(Date.now() + 7200000), aceita_atraso: false })).status === 200 && (await on(lena, 'avisos')).data.filter(x => x.tipo === 'prazo').length === 1);

/* writing and delivering */
const key = 'tarefa:' + T.id, text = 'Ich finde das wichtig, weil wir sprechen jeden Tag darüber. <img src=x onerror=alert(1)>';
await on(lena, 'escrito-guardar', { chave: key, titulo: 'Leserbrief', dados: {}, texto: text });
ok('the draft is kept, and only for its author', (await on(lena, 'escrito', { chave: key })).data.texto === text && (await on(ben, 'escrito', { chave: key })).data === null && (await on(lena, 'painel')).data.escritos[0].palavras > 5);
ok('strange draft names are refused', (await on(lena, 'escrito-guardar', { chave: 'x', titulo: 'x', texto: '' })).status === 400);
{ // two devices, one draft
  const P1 = 'phone-0001', P2 = 'laptop-001', put = async (aparelho, base, texto) => await new Promise(y => setTimeout(y, 3)) || on(lena, 'escrito-guardar', { chave: 'livre:zwei', titulo: 'x', texto, aparelho, base });
  const a = (await put(P1, null, 'eins')).data.em, b = (await put(P2, a, 'zwei')).data.em, late = await put(P1, a, 'drei');
  ok('an older version from another device writes over nothing', late.status === 409 && late.data.error === 'conflict' && (await on(lena, 'escrito', { chave: 'livre:zwei' })).data.texto === 'zwei', late);
  ok('the same device goes on without asking', (await put(P2, a, 'zwei!')).status === 200);
  await on(lena, 'escrito-apagar', { chave: 'livre:zwei', aparelho: P1, base: a });
  ok('throwing away an old version keeps the newer one', (await on(lena, 'escrito', { chave: 'livre:zwei' })).data?.texto === 'zwei!');
  ok('after choosing, the chosen text is kept', b && (await put(P1, (await on(lena, 'escrito', { chave: 'livre:zwei' })).data.atualizado_em, 'drei')).status === 200);
  const old = async (who = lena, chave = 'livre:zwei') => (await on(who, 'versoes', { chave })).data;
  ok('the text that was not chosen stays, for its author only', (await old()).some(v => v.texto === 'zwei!') && (await old(ben)).length === 0, await old());
  const n = (await old()).length; await put(P2, (await on(lena, 'escrito', { chave: 'livre:zwei' })).data.atualizado_em, 'drei und mehr');
  ok('going on with the same text keeps no extra version', (await old()).length === n);
  const v = { id: uid(), chave: 'livre:zwei', texto: 'von Hand beiseite gelegt' };
  await on(lena, 'versao-guardar', v); await on(lena, 'versao-guardar', v); await on(ben, 'versao-guardar', { ...v, texto: 'von Ben' });
  ok('putting a version aside twice keeps one, and nobody writes into the list of another', (await old()).filter(x => x.texto === v.texto).length === 1 && !(await old()).some(x => x.texto === 'von Ben') && (await old(ben)).length === 1);
  ok('versions leave with the download', (await call(lena, 'export')).data.versoes.length === (await old()).length);
  await sql("UPDATE versoes SET em=?1 WHERE texto='zwei!'", iso(Date.now() - 31 * 864e5)).run();
  ok('after 30 days a version is not shown', !(await old()).some(x => x.texto === 'zwei!')); await cleanup(DB);
  ok('and the daily run deletes it', !await sql("SELECT 1 x FROM versoes WHERE texto='zwei!'").first() && (await old()).length > 0);
  await on(lena, 'escrito-apagar', { chave: 'livre:zwei' });
  await on(lena, 'escrito-guardar', { chave: key, titulo: 'Leserbrief', texto: 'anderer Text', aparelho: P2 });
  const r = await on(lena, 'entregar', { tarefa: T.id, texto: text, aparelho: P1, base: a });
  ok('a text written elsewhere stops the delivery until the person chooses', r.data.error === 'draft_conflict' && (await on(lena, 'escrito', { chave: key })).data.texto === 'anderer Text' && (await sql('SELECT count(*) n FROM entregas_turma').first()).n === 0, r);
}
{
  const chave = 'livre:duas-abas', aparelho = 'same-browser', titulo = 'Rascunho de teste';
  const put = (base, texto, revisoes = {}) => on(lena, 'escrito-guardar', { chave, titulo, texto, aparelho, base, revisao: uid(), ...revisoes });
  const inicial = (await put(null, 'Erster Text.')).data.em;
  const textos = ['Erste Änderung.', 'Zweite Änderung.'];
  const resultados = await Promise.all(textos.map(texto => put(inicial, texto)));
  const vencedor = resultados.findIndex(x => x.status === 200), salvo = await on(lena, 'escrito', { chave });
  ok('two tabs editing the same base cannot both save', vencedor >= 0 && resultados[1 - vencedor].data.error === 'conflict' && salvo.data.texto === textos[vencedor] && salvo.data.atualizado_em > inicial, resultados);
  const revisao = uid(), repetir = await put(inicial, salvo.data.texto, { revisao });
  ok('retrying the same edit after losing its response is acknowledged', repetir.status === 200 && (await on(lena, 'escrito', { chave })).data.texto === salvo.data.texto);
  const texto = 'Weiter aus dem anderen Tab.', retomada = await put(inicial, texto, { anterior: revisao });
  ok('a tab can continue an exact adopted revision before seeing its receipt', retomada.status === 200 && (await on(lena, 'escrito', { chave })).data.texto === texto);
  const apagar = await on(lena, 'escrito-apagar', { chave, aparelho, base: inicial, revisao: uid() });
  ok('trying to discard an outdated copy reports conflict and retains the current draft', apagar.status === 409 && (await on(lena, 'escrito', { chave })).data.texto === texto);
  await on(lena, 'escrito-apagar', { chave });
}
{
  const quantas = async chave => (await sql('SELECT count(*) n FROM versoes WHERE user_id=?1' + (chave ? ' AND chave=?2' : ''), ...[ben.id, chave].filter(Boolean)).first()).n, em = i => iso(Date.now() - (400 - i) * 1000);
  for (let i = 0; i < 205; i++) await sql('INSERT INTO versoes(user_id,id,chave,texto,em) VALUES(?1,?2,?3,?4,?5)', ben.id, uid(), 'livre:v' + i, 'Text ' + i, em(i)).run();
  await sql('INSERT INTO versoes(user_id,id,chave,texto,em) VALUES(?1,?2,?3,?4,?5)', lena.id, uid(), 'livre:v0', 'Text 0', em(0)).run();
  await on(ben, 'versao-guardar', { id: uid(), chave: 'livre:neu', texto: 'Neu.' });
  ok('one person keeps at most 200 versions, the newest', await quantas() === 200 && await quantas('livre:neu') === 1 && await quantas('livre:v0') === 0 && await quantas('livre:v204') === 1 && !!await sql("SELECT 1 x FROM versoes WHERE user_id=?1 AND chave='livre:v0'", lena.id).first(), await quantas());
  let base = null; for (let i = 0; i < 24; i++) base = (await on(ben, 'escrito-guardar', { chave: 'livre:viele', titulo: 'x', texto: 'Fassung ' + i, aparelho: 'geraet-00' + i, base, revisao: uid() })).data.em;
  ok('and at most 20 of one text, also when a save puts them aside', await quantas('livre:viele') === 20 && await quantas() <= 200 && await quantas('livre:v204') === 1, [await quantas('livre:viele'), await quantas()]);
  await on(ben, 'escrito-apagar', { chave: 'livre:viele' }); await sql("DELETE FROM versoes WHERE user_id=?1 OR texto='Text 0'", ben.id).run();
}
ok('a page of somebody else is refused', (await call({ cookie: ben.cookie, page: lena.id }, 'app/escrito-guardar', { chave: 'livre', titulo: 'x', texto: 'von Lena' })).data.error === 'account_changed' && (await on(ben, 'escrito', { chave: 'livre' })).data === null && (await call({ cookie: ben.cookie, page: ben.id }, 'app/painel', {})).status === 200);
const twice = await Promise.all([1, 2].map(() => on(lena, 'entregar', { tarefa: T.id, texto: text })));
ok('delivering twice leaves one text', twice.every(x => x.data.estado === 'entregue') && (await sql('SELECT count(*) n FROM entregas_turma').first()).n === 1, twice.map(x => x.data));
const outro = await on(lena, 'entregar', { tarefa: T.id, texto: 'Eine andere Fassung.' });
ok('a receipt identifies the delivery and distinguishes a different text', twice.every(x => x.data.id === outro.data.id && x.data.mesmo_texto === true) && outro.data.repetida === true && outro.data.mesmo_texto === false, outro.data);
ok('delivering clears the draft and tells both', (await on(lena, 'escrito', { chave: key })).data === null && (await on(lena, 'avisos')).data.some(x => x.tipo === 'entregue') && (await on(weber, 'avisos')).data.filter(x => x.tipo === 'entrega').length === 1);
ok('after the first text the prompt stays', (await on(weber, 'atividade-texto', { id: T.id, titulo: 'x', enunciado: 'y' })).status === 409 && (await on(weber, 'atividade-apagar', { id: T.id })).status === 409);
await sql('UPDATE aufgabas_turma SET prazo=?1', iso(Date.now() - 1000)).run();
ok('late is refused when the teacher said so', (await on(ben, 'entregar', { tarefa: T.id, texto: 'zu spät' })).data.error === 'task_closed');
ok('the older route follows the same rule', (await call(ben, 'entregas_turma', { tarefa_id: T.id, turma_id: azul.id, aluno_id: ben.id, aluno_email: ben.email, texto: 'x', status: 'enviada' })).status === 403);
await on(weber, 'atividade-prazo', { id: T.id, prazo: iso(Date.now() - 1000), aceita_atraso: true });
ok('late is marked when it is allowed', (await on(ben, 'entregar', { tarefa: T.id, texto: 'zu spät, aber da' })).data.estado === 'entregue' && (await on(weber, 'painel')).data.fila.find(x => x.aluno === 'Ben').atrasada === 1);
ok('a stranger delivers nothing', (await on(rui, 'entregar', { tarefa: T.id, texto: 'x' })).status === 403);

{ // the same task delivered from the second device with another text
  const r = (await on(lena, 'entregar', { tarefa: T.id, texto: 'Vom anderen Gerät.' })).data;
  ok('a second delivery with another text says so and keeps it', r.repetida && r.outra === true && (await on(lena, 'versoes', { chave: key })).data.some(v => v.texto === 'Vom anderen Gerät.') && (await on(lena, 'tarefa', { id: T.id })).data.texto === text, r);
  ok('the same text again is no other version', (await on(lena, 'entregar', { tarefa: T.id, texto: text })).data.outra === undefined);
  await sql('DELETE FROM turma_membros WHERE user_id=?1', ben.id).run();
  const k = (await on(weber, 'atividade', { id: T.id })).data, p = (await on(weber, 'painel')).data.atividades.find(x => x.id === T.id), z = (await on(weber, 'analise', { turma: azul.id })).data.atividades.find(x => x.id === T.id);
  ok('who left the class does not make "2 of 1 delivered"', [k, p, z].every(x => x.entregues === 1) && k.alunos === 1 && k.presa === 1 && p.corrigir === 2, [k, p, z]);
  await sql('INSERT INTO turma_membros(turma_id,user_id,joined_at) VALUES(?1,?2,?3)', azul.id, ben.id, iso()).run();
}

/* feedback */
const d = (await on(weber, 'painel')).data.fila.find(x => x.aluno === 'Lena').id, at = text.indexOf('weil');
const good = { geral: 'Gut.', pontos: { conteudo: 3, estrutura: 4, vocabulario: 3, gramatica: 2 }, notas: { conteudo: 'fehlt', estrutura: '', vocabulario: '', gramatica: '' }, frases: [{ inicio: at, trecho: 'weil wir sprechen jeden Tag darüber', melhor: 'weil wir jeden Tag darüber sprechen', comentario: 'Verb ans Ende', categoria: 'gramatica', tipo: 'Lugar do verbo' }] };
ok('only the teacher of the class opens the text', (await on(rui, 'entrega', { id: d })).status === 404 && (await on(weber, 'entrega', { id: d })).data.texto === text);
ok('unfinished feedback is kept with missing points', (await on(weber, 'correcao-guardar', { id: d, correcao: { ...good, pontos: { conteudo: 3 } } })).status === 200 && (await on(weber, 'entrega', { id: d })).data.rascunho.pontos.gramatica === null && (await on(weber, 'painel')).data.fila.find(x => x.id === d).comecada === 1);
{ // a teacher on two devices
  const save = (aparelho, base, geral) => on(weber, 'correcao-guardar', { id: d, aparelho, base, correcao: { ...good, geral } }), now = async () => (await on(weber, 'entrega', { id: d })).data;
  const a = (await now()).guardado_em; await new Promise(y => setTimeout(y, 3)); await save('laptop-001', a, 'Am Laptop.'); const late = await save('phone-0001', a, 'Am Handy.');
  ok('remarks from another device are not written over', late.data.error === 'conflict' && (r = await now()).rascunho.geral === 'Am Laptop.' && r.guardado_de === 'laptop-001', late);
  await save('phone-0001', r.guardado_em, 'Am Handy.');
  ok('after choosing, the other remarks stay among the versions of the teacher', (await now()).rascunho.geral === 'Am Handy.' && (await on(weber, 'versoes', { chave: 'correcao:' + d })).data.some(v => JSON.parse(v.texto).geral === 'Am Laptop.') && (await on(rui, 'versoes', { chave: 'correcao:' + d })).data.length === 0);
  const base = (await now()).guardado_em, textos = ['Erste Bemerkung.', 'Zweite Bemerkung.'];
  const salvos = await Promise.all(textos.map(geral => on(weber, 'correcao-guardar', { id: d, aparelho: 'phone-0001', base, revisao: uid(), correcao: { ...good, geral } })));
  const vencedor = salvos.findIndex(x => x.status === 200);
  ok('two tabs of one teacher cannot save different remarks against the same version', vencedor >= 0 && salvos[1 - vencedor].data.error === 'conflict' && (await now()).rascunho.geral === textos[vencedor], salvos);
}
ok('the pupil sees nothing before it is published', (await on(lena, 'tarefa', { id: T.id })).data.feedback === null);
ok('publishing asks for the four points', (await on(weber, 'publicar', { id: d, pedido: uid(), versao: -1, correcao: { ...good, pontos: { conteudo: 3 } } })).data.error === 'points_missing');
ok('a remark must sit on the text it quotes', (await on(weber, 'correcao-guardar', { id: d, correcao: { ...good, frases: [{ ...good.frases[0], inicio: 0 }] } })).status === 400);
ok('remarks cannot overlap', (await on(weber, 'correcao-guardar', { id: d, correcao: { ...good, frases: [good.frases[0], { ...good.frases[0], inicio: at + 1, trecho: text.slice(at + 1, at + 5) }] } })).status === 400);
ok('points outside 0 to 4 are refused', (await on(weber, 'correcao-guardar', { id: d, correcao: { ...good, pontos: { ...good.pontos, gramatica: 5 } } })).status === 400);
{
  const n = async () => (await sql("SELECT count(*) n FROM versoes WHERE chave LIKE 'correcao%'").first()).n, antes = await n(), guarda = (who, id) => on(who, 'versao-guardar', { id: uid(), chave: 'correcao:' + id, texto: '{"geral":"x"}' });
  ok('a pupil cannot store versions of remarks', (await guarda(lena, d)).status === 404 && (await on(lena, 'versao-guardar', { id: uid(), chave: 'correcao', texto: 'x' })).status === 404);
  ok('nor a teacher for a class of somebody else', (await guarda(rui, d)).status === 404 && (await guarda(rui, uid())).status === 404 && await n() === antes);
  ok('the teacher of the class can', (await guarda(weber, d)).status === 200 && await n() === antes + 1);
}
{ // remarks saved on another device after this page was opened
  await on(weber, 'correcao-guardar', { id: d, correcao: { ...good, geral: 'Vom Laptop.' } });
  const visto = (await on(weber, 'entrega', { id: d })).data.guardado_em, tenta = base => on(weber, 'publicar', { id: d, pedido: uid(), versao: -1, base, correcao: good });
  const cegos = [await tenta(null), await tenta('2000-01-01T00:00:00.000Z')];
  ok('remarks of another device are not published over unseen', cegos.every(x => x.status === 409 && x.data.error === 'draft_conflict') && (await on(weber, 'entrega', { id: d })).data.rascunho.geral === 'Vom Laptop.' && (await sql('SELECT count(*) n FROM ai_school_review_versions').first()).n === 0 && !!visto, cegos);
  await on(weber, 'correcao-guardar', { id: d, correcao: good });
}
const pedido = uid(), pub = () => on(weber, 'publicar', { id: d, pedido, versao: -1, base: '2000-01-01T00:00:00.000Z', correcao: { ...good, extra: 'x' } }); // the same remarks, saved from elsewhere, are no conflict
ok('publishing twice stores one version', (await pub()).data.estado === 'publicado' && (await pub()).data.estado === 'publicado' && (await sql('SELECT count(*) n FROM ai_school_review_versions').first()).n === 1);
ok('another tab cannot publish over it', (await on(weber, 'publicar', { id: d, pedido: uid(), versao: -1, base: null, correcao: good })).data.error === 'conflict');
await Promise.all(jobs);
ok('the pupil reads it, without unexpected fields', (r = (await on(lena, 'tarefa', { id: T.id, lido: true })).data).feedback.pontos.gramatica === 2 && !('extra' in r.feedback) && r.versoes === 1 && (await on(lena, 'painel')).data.tarefas[0].lido_em);
ok('the mail carries no text', mails.some(m => m.to === lena.email && /retorno/i.test(m.subject)) && !mails.some(m => /Verb ans Ende|weil wir/.test(m.text)));
ok('a corrected version is new again for the pupil', (await on(weber, 'publicar', { id: d, pedido: uid(), versao: 0, correcao: { ...good, geral: 'Sehr gut.' } })).data.estado === 'publicado' && (r = (await on(lena, 'tarefa', { id: T.id })).data).versoes === 2 && r.lido_em === null && r.feedback.geral === 'Sehr gut.' && (await on(lena, 'avisos')).data.some(x => x.tipo === 'versao'));
ok('published feedback cannot be given back', (await on(weber, 'devolver', { id: d, recado: 'x' })).status === 409);
const e = (await on(weber, 'painel')).data.fila[0].id;
ok('giving a text back needs a message', (await on(weber, 'devolver', { id: e, recado: ' ' })).status === 400);
await on(weber, 'correcao-guardar', { id: e, correcao: { ...good, frases: [] } });
ok('a text goes back with the message', (await on(weber, 'devolver', { id: e, recado: 'Mais uma frase.' })).data.estado === 'devolvido' && (r = (await on(ben, 'tarefa', { id: T.id })).data).recado === 'Mais uma frase.' && r.status === 'recusada' && (await on(weber, 'painel')).data.fila.length === 0);
ok('it can be delivered again, once', (await on(ben, 'entregar', { tarefa: T.id, texto: 'neuer Text' })).data.repetida === undefined && (await on(weber, 'entrega', { id: e })).data.rascunho === null && (await on(weber, 'entrega', { id: e })).data.texto === 'neuer Text' && (await on(ben, 'entregar', { tarefa: T.id, texto: 'noch einer' })).data.repetida === true);
await on(weber, 'atividade-encerrar', { id: T.id, encerrar: true });
ok('a closed activity can be opened again', (await on(ben, 'painel')).data.tarefas[0].encerrada_em && (await on(weber, 'atividade-encerrar', { id: T.id, encerrar: false })).status === 200 && !(await on(ben, 'painel')).data.tarefas[0].encerrada_em);
r = (await on(weber, 'analise', { turma: azul.id })).data;
ok('the analysis counts published remarks and names nobody', r.total === 1 && r.erros[0][0] === 'Lugar do verbo' && !/Lena|Ben/.test(JSON.stringify(r)) && (await on(rui, 'analise', { turma: azul.id })).status === 404, r);
ok('who has not delivered', (await on(weber, 'atividade', { id: T.id })).data.faltam.length === 0);

/* practice, own mock exam, cards */
const h = { id: uid(), titulo: 'Simulado IVA 2 (A2)', tipo: 'Schreib eine E-Mail.', nivel: 'A2', texto: 'Sehr geehrte Damen und Herren', min_palavras: 40, prova_min: 45, autoavaliacao: { itens: ['a'], feitos: [true] } };
await on(lena, 'pratica-guardar', h); await on(lena, 'pratica-guardar', h);
ok('a practice text is stored once and stays private', (r = (await on(lena, 'progresso')).data).textos.length === 2 && r.textos[0].palavras === 5 && r.textos.some(x => x.retorno && x.erros[0] === 'Lugar do verbo') && (await on(ben, 'texto', { id: h.id })).status === 404, r);
{
  const chave = 'livre:retomada', titulo = h.titulo;
  const primeira = { ...h, id: uid(), chave };
  await on(ben, 'escrito-guardar', { chave, titulo, texto: primeira.texto });
  await on(ben, 'pratica-guardar', primeira);
  await on(ben, 'escrito-guardar', { chave, titulo, texto: 'Neuer Entwurf.' });
  const repetir = await on(ben, 'pratica-guardar', primeira);
  ok('a retry acknowledges the first result and retains a new practice draft', repetir.data?.id === primeira.id && (await on(ben, 'escrito', { chave })).data?.texto === 'Neuer Entwurf.');
  await on(ben, 'escrito-apagar', { chave });
  await sql('DELETE FROM historico WHERE id=?1 AND user_id=?2', primeira.id, ben.id).run();
}
ok('asking the teacher for an opinion, once', (await on(lena, 'pedir-retorno', { texto: h.id, turma: azul.id })).data.estado === 'pedido' && (await on(lena, 'pedir-retorno', { texto: h.id, turma: azul.id })).data.estado === 'ja_pedido' && (await on(weber, 'painel')).data.fila.some(x => x.titulo === h.titulo));
ok('classmates do not see it, not even through the older route', (await on(ben, 'painel')).data.tarefas.length === 1 && (await on(ben, 'tarefa', { id: h.id })).status === 404 && (await app.fetch(new Request(origin + '/api/v1/aufgabas_turma?turma_id=eq.' + azul.id, { headers: { Cookie: ben.cookie } }), env, { waitUntil() {} }).then(x => x.json())).length === 1);
ok('somebody else\'s text cannot be sent', (await on(ben, 'pedir-retorno', { texto: h.id, turma: azul.id })).status === 404);
const card = { id: uid(), wort: 'die Anmeldung', bedeutung: 'a inscrição', beispiel: '' };
await on(lena, 'cartao-guardar', card);
ok('a card belongs to one person', (await on(ben, 'cartao-guardar', { ...card, wort: 'x' })).status === 409 && (await on(ben, 'cartao-excluir', { id: card.id })).data.estado === 'nada' && (await on(lena, 'cartoes')).data[0].wort === 'die Anmeldung');
await sql('UPDATE vocabulario SET proxima_revisao=?1', '2026-01-01').run();
ok('a remembered card rests longer, and a retry changes nothing', (r = (await on(lena, 'cartao-rever', { id: card.id, como: 'lembrei' })).data).dias > 1 && (await on(lena, 'cartao-rever', { id: card.id, como: 'lembrei' })).data.dias === r.dias, r);
await sql('UPDATE vocabulario SET proxima_revisao=?1,intervalo_dias=30', '2026-01-01').run();
ok('a forgotten card comes back tomorrow', (await on(lena, 'cartao-rever', { id: card.id, como: 'esqueci' })).data.dias === 1);
ok('a card can be deleted', (await on(lena, 'cartao-excluir', { id: card.id })).data.estado === 'excluido');

/* account */
ok('three separate permissions, all off at first', Object.values((await on(lena, 'conta')).data.ia).every(x => x === false) && (await on(lena, 'ia-guardar', { pratica: false, fotos: true, escola: false })).data.fotos === true && (await on(lena, 'conta')).data.ia.pratica === false);
const other = { email: lena.email }; await call(other, 'auth/login', { email: lena.email, password: PASS });
ok('open places are listed without device or address', (r = (await on(lena, 'conta')).data.aberta).length === 2 && r.filter(x => x.aqui).length === 1 && Object.keys(r[0]).sort().join() === 'aqui,em');
ok('other places can be closed', (await call(lena, 'auth/sessions-close')).data.closed === 1 && (await on(other, 'conta')).status === 401 && (await on(lena, 'conta')).status === 200);
ok('the password changes only with the present one', (await call(lena, 'auth/password-change', { current: 'errada-errada', password: PASS + '2' })).status === 401 && (await call(lena, 'auth/password-change', { current: PASS, password: PASS + '2' })).status === 200 && (await on(lena, 'conta')).status === 200);
await call(lena, 'auth/email-change', { email: 'lena.nova@example.test', password: PASS + '2' }); await Promise.all(jobs);
const link = mails.filter(m => m.to === 'lena.nova@example.test').pop().text.match(/#email=([0-9a-f]{64})/)[1];
ok('the old address counts until the new one is confirmed', (await on(lena, 'conta')).data.email === lena.email && (await call(null, 'auth/email-confirm', { token: link })).status === 200 && (await on(lena, 'conta')).data.email === 'lena.nova@example.test' && (await call(null, 'auth/email-confirm', { token: link })).status === 400);
ok('deletion is asked for with the word, and can be taken back', (await on(lena, 'exclusao-pedir', { confirmar: 'sim' })).status === 400 && (await on(lena, 'exclusao-pedir', { confirmar: 'EXCLUIR' })).data.estado === 'requested' && (await on(lena, 'conta')).data.exclusao && (await on(lena, 'exclusao-cancelar')).data.estado === 'cancelado' && !(await on(lena, 'conta')).data.exclusao);
ok('staff cannot delete themselves here', (await on(weber, 'exclusao-pedir', { confirmar: 'EXCLUIR' })).status === 403);
ok('the teacher sends a password link and never sees it', (r = await on(weber, 'aluno-senha', { turma: azul.id, aluno: ben.id })).status === 200 && !/token/.test(JSON.stringify(r.data)) && (await on(rui, 'aluno-senha', { turma: azul.id, aluno: ben.id })).status === 404 && (await on(weber, 'aluno-senha', { turma: azul.id, aluno: rui.id })).status === 404);
r = await call(weber, 'auth/totp-change', { code: '000000' });
const change = (await call(weber, 'auth/totp-change', { code: await weber.code() })).data;
ok('a new phone needs the present code, then its own', r.status === 401 && (await call(weber, 'auth/totp-change', { confirm: '000000' })).status === 401 && (await call(weber, 'auth/totp-change', { confirm: await totpCode(unbase32(change.secret), Math.floor(Date.now() / 30000)) })).status === 200 && (await on(weber, 'painel')).status === 200);

/* administration */
ok('a code opens one action and no second one', (await call(chefe, 'admin/close-account', { id: uid(), code: await chefe.code() })).data.state === 'unavailable' && (await call(chefe, 'admin/close-account', { id: uid(), code: await chefe.now() })).data.error === 'invalid_code');
{ // two pages with the same code at the same moment
  const code = await chefe.code(), both = await Promise.all([1, 2].map(() => call(chefe, 'admin/close-account', { id: uid(), code })));
  ok('the same code twice at once opens one', both.filter(x => x.status === 200).length === 1, both.map(x => x.status));
}
const adm = async (name, body = {}) => call(chefe, 'admin/' + name, { code: await chefe.code(), ...body });
ok('changing the teacher asks for one with a second factor', (await adm('class-transfer', { id: azul.id, to: ben.id })).data.state === 'unavailable' && (await adm('class-transfer', { id: azul.id, to: rui.id })).data.state === 'saved' && (await on(weber, 'turma', { id: azul.id })).status === 404 && (await on(rui, 'entrega', { id: d })).status === 200);
ok('an archived class disappears for its pupils, texts stay', (await adm('class-archive', { id: azul.id })).data.state === 'saved' && (await on(ben, 'painel')).data.turmas.length === 0 && (await on(ben, 'progresso')).data.textos.length === 1);
ok('it can be reopened with a teacher', (await adm('class-reopen', { id: azul.id, to: rui.id })).data.state === 'saved' && (await on(ben, 'painel')).data.turmas.length === 1);
ok('an account with classes is not closed', (await adm('close-account', { id: rui.id })).data.state === 'blocked' && (await adm('close-account', { id: weber.id })).data.state === 'erased' && (await on(weber, 'painel')).status === 401);
ok('the work of a closed account stays with the class', (await on(rui, 'entrega', { id: d })).data.feedback.geral === 'Sehr gut.');
ok('resetting a factor needs the box and the code', (await adm('factor-reset', { id: rui.id })).status === 400 && (await adm('factor-reset', { id: rui.id, checked: true, code: '000000' })).status === 401 && (await adm('factor-reset', { id: rui.id, checked: true })).data.state === 'saved' && (await on(rui, 'painel')).status === 401);
{ // nothing happened: nothing on the record, nothing else touched
  const vila = uid(), logs = async () => (await sql('SELECT count(*) n FROM audit_logs').first()).n;
  await sql("INSERT INTO turmas(id,professor_id,nome,codigo,nivel) VALUES(?1,?2,'Turma Vila','VVVV22','A2')", vila, chefe.id).run();
  await adm('class-ai', { id: vila, enabled: true });
  const n = await logs(), ai = () => sql('SELECT 1 x FROM ai_class_allowlist WHERE class_id=?1', vila).first();
  r = (await adm('class-transfer', { id: vila, to: chefe.id })).data.state;
  ok('a transfer that changes nothing keeps the permission', r === 'unavailable' && await ai() && await logs() === n, r);
  await adm('class-ai', { id: uid(), enabled: false });
  ok('switching off what is not there is not recorded', await logs() === n);
}
{ // a new password, and a link that ends between the question and the answer
  const at = iso(new Date(Date.now() + 3600000)), link = async (kind, value = '') => { const t = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join(''), id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join(''); await sql('INSERT INTO verification(id,identifier,value,expiresAt,createdAt,updatedAt) VALUES(?1,?2,?3,?4,?5,?5)', id, kind + ':' + ben.id, value, at, iso()).run(); return t; };
  const gone = kind => ({ ...base, DB: { ...DB, prepare: q => DB.prepare(q), batch: async l => { if (l.length > 1) await sql('DELETE FROM verification WHERE identifier=?1', kind + ':' + ben.id).run(); return DB.batch(l); } } });
  const kept = async () => (await on(ben, 'painel')).status === 200, logged = async a => (await sql('SELECT count(*) n FROM audit_logs WHERE action=?1 AND target_user_id=?2', a, ben.id).first()).n;
  const late = await link('reset'); env = gone('reset'); r = await call(null, 'auth/reset', { token: late, password: PASS + 'x' }); env = base;
  ok('a link that ended in between changes nothing and signs nobody out', r.data.error === 'invalid_token' && await kept() && await logged('PASSWORD_RESET') === 0, r);
  await sql("INSERT INTO verification(id,identifier,value,expiresAt,createdAt,updatedAt) VALUES('keep',?1,'',?2,?3,?3)", 'reset:' + ben.id, at, iso()).run();
  r = await call(null, 'auth/email-confirm', { token: await link('email', rui.email) });
  ok('an address that is taken changes nothing', r.status === 400 && await sql("SELECT 1 x FROM verification WHERE id='keep'").first() && await logged('EMAIL_CHANGED') === 0, r);
  r = await call(null, 'auth/reset', { token: await link('reset'), password: PASS });
  ok('a new password ends the sessions and is on the record', r.status === 200 && !await kept() && await logged('PASSWORD_RESET') === 1, r);
  await call(ben, 'auth/login', { email: ben.email, password: PASS });
}
r = (await adm('log')).data;
{ // the copy of one's own data: complete, and with nobody else in it
  const mine = (await call(ben, 'export')).data, hers = (await call(chefe, 'export')).data, all = JSON.stringify(mine);
  ok('the download has the record of the account and names no other person', mine.registro.some(x => x.action === 'CLASS_ACCEPT' && !x.por_mim) && mine.registro.some(x => x.action === 'PASSWORD_RESET' && x.por_mim) && ['turma_pedidos', 'turma_bloqueios', 'correcoes', 'rascunhos_automaticos'].every(k => Array.isArray(mine[k])) && ![weber, rui, chefe, lena].some(p => all.includes(p.id) || all.includes(p.email)) && hers.registro.length > 5, mine.registro);
}
ok('the record names actions, never texts or secrets', r.some(x => x.action === 'CLASS_ARCHIVE') && !/pbkdf2|token|weil wir/.test(JSON.stringify(r)));
{ // a class that changes hands, is archived, and a pupil who leaves for good
  const ida = await person('Idalina'), otto = await person('Otto', 'teacher'), vera = await person('Vera', 'teacher'), mar = { id: uid(), nome: 'Turma Mar', nivel: 'A2' };
  mar.codigo = (await on(otto, 'turma-criar', mar)).data.codigo; await on(ida, 'turma-pedir', { codigo: mar.codigo }); await on(otto, 'responder', { turma: mar.id, aluno: ida.id, aceitar: true });
  const t1 = { ...T, id: uid(), turma: mar.id, prazo: null, aceita_atraso: true }, t2 = { ...t1, id: uid() }; for (const t of [t1, t2]) await on(otto, 'atividade-criar', t);
  await on(ida, 'entregar', { tarefa: t1.id, texto: text }); const own = { ...h, id: uid() }; await on(ida, 'pratica-guardar', own); await on(ida, 'pedir-retorno', { texto: own.id, turma: mar.id });
  const e = (await on(otto, 'painel')).data.fila[0].id, chave = 'correcao:' + e, seen = async who => (await on(who, 'versoes', { chave })).data.length + (await call(who, 'export')).data.versoes.length;
  await on(otto, 'versao-guardar', { id: uid(), chave, texto: '{"geral":"Zitat von Idalina"}' });
  const [e2, v2] = [(await on(otto, 'painel')).data.fila[1].id, { v: 2, geral: 'Nochmal von Idalina', pontos: { conteudo: 3, estrutura: 3, vocabulario: 3, gramatica: 3 }, notas: {}, frases: [] }];
  await on(otto, 'correcao-guardar', { id: e, correcao: v2 }); await on(otto, 'publicar', { id: e2, pedido: uid(), versao: -1, correcao: v2 });
  const quotes = async who => { const x = (await call(who, 'export')).data; return x.correcoes.length + x.retornos_publicados.length; }, had = await quotes(otto);
  const before = await seen(otto); await adm('class-transfer', { id: mar.id, to: vera.id });
  ok('nor takes remarks on them along in the download', had === 2 && await quotes(otto) === 0, [had, await quotes(otto)]);
  ok('who hands a class over no longer reads versions of remarks on its texts', before === 2 && await seen(otto) === 0, [before, await seen(otto)]);
  await adm('class-archive', { id: mar.id });
  const older = (who, path, b) => call(who, path, b).then(x => x.status);
  ok('an archived class is not opened again by its teacher', (await on(vera, 'turma-codigo', { id: mar.id, acao: 'open' })).status === 404 && (await call(vera, 'rpc/sprach_class_access', { p_class: mar.id, p_action: 'rotate' })).data === 'denied' && (await on(ben, 'turma-pedir', { codigo: mar.codigo })).data.estado === 'unavailable');
  ok('nor does it take texts, tasks or school AI', await older(ida, 'entregas_turma', { tarefa_id: t2.id, turma_id: mar.id, aluno_id: ida.id, aluno_email: ida.email, texto: 'x', status: 'enviada' }) === 403 && await older(vera, 'aufgabas_turma', { id: uid(), turma_id: mar.id, niveau: 'A2', aufgabenstellung: 'x' }) === 403 && (await adm('class-ai', { id: mar.id, enabled: true })).data.state === 'unavailable');
  await on(ida, 'exclusao-pedir', { confirmar: 'EXCLUIR' }); const ask = (await adm('requests')).data.find(x => x.email === ida.email);
  const done = await adm('close-request', { id: ask.request_id, action: 'complete' }), left = [];
  for (const { name } of (await sql("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'").all()).results) if (/idalina/i.test(JSON.stringify((await sql('SELECT * FROM "' + name + '"').all()).results)) || JSON.stringify((await sql('SELECT * FROM "' + name + '"').all()).results).includes(ida.id)) left.push(name);
  ok('after an account is erased no table names the person', done.data.state === 'erased' && !left.length, left);
}
{ // the second administrator: made outside the site, by the script of the operator
  const { spawnSync } = await import('node:child_process'), out = spawnSync(process.execPath, [new URL('../scripts/invite.mjs', import.meta.url).pathname, 'nora@example.test', 'admin', 'Nora', "O'Neil"], { encoding: 'utf8', env: { ...process.env, SITE: origin } });
  for (const line of out.stdout.split('\n').filter(Boolean)) await sql(line).run();
  const nora = { email: 'nora@example.test' }, link = out.stderr.match(/https:\S+#token=([0-9a-f]{64})/);
  ok('the link of the script leads to this site, and the account has no password before it is used', link[0].startsWith(origin + '/reset-password#') && (await call({}, 'auth/login', { email: nora.email, password: PASS })).status === 401);
  await call(null, 'auth/reset', { token: link[1], password: PASS }); await call(nora, 'auth/login', { email: nora.email, password: PASS }); await call(nora, 'auth/totp-enroll', {}); await Promise.all(jobs);
  const key = (await call(nora, 'auth/totp-enroll', { mailCode: mails.filter(m => m.to === nora.email).pop().text.match(/\n(\d{6})\n/)[1] })).data.secret, denied = (await call(nora, 'admin/users')).status;
  await call(nora, 'auth/totp-verify', { code: await totpCode(unbase32(key), Math.floor(Date.now() / 30000)) });
  ok('the second administrator comes in with an own second step', denied === 403 && (r = (await call(nora, 'admin/users', { query: 'nora' })).data).contas[0]?.role === 'admin' && r.contas[0].name === "Nora O'Neil", [denied, r]);
  const id = r.contas[0].id, same = b => adm('role', { id, from: 'admin', to: 'teacher', ...b });
  ok('it is on the record, and one administrator can only give the other a new second step', (await adm('log', { filter: 'papeis' })).data.some(x => x.action === 'ACCOUNT_SETUP' && x.target === "Nora O'Neil") && (await same()).data.state === 'denied' && (await adm('link', { id })).data.state === 'unavailable' && (await adm('suspend', { id, on: true, reason: 'x' })).data.state === 'unavailable'
    && (await adm('factor-reset', { id, checked: true })).data.state === 'saved' && (await call(nora, 'admin/users')).status === 401 && (await adm('factor-reset', { id: chefe.id, checked: true })).data.state === 'unavailable');
}
{ // somebody who knew the password asked for another address; the owner of the account then changes the password
  const ask = async to => { await call(ben, 'auth/email-change', { email: to, password: PASS }); await Promise.all(jobs); return mails.filter(m => m.to === to).pop().text.match(/#email=([0-9a-f]{64})/)[1]; };
  const one = await ask('dieb1@example.test'); await call(ben, 'auth/password-change', { current: PASS, password: PASS + 'n' });
  const after = await call(null, 'auth/email-confirm', { token: one });
  await call(null, 'auth/forgot', { email: ben.email }); await call(ben, 'auth/password-change', { current: PASS + 'n', password: PASS });
  const two = await ask('dieb2@example.test'); await call(null, 'auth/forgot', { email: ben.email }); await Promise.all(jobs);
  const reset = await call(null, 'auth/reset', { token: mails.filter(m => m.to === ben.email && /#token=/.test(m.text)).pop().text.match(/#token=([0-9a-f]{64})/)[1], password: PASS });
  const last = await call(null, 'auth/email-confirm', { token: two });
  ok('a new password also ends a change of address that is still open', after.status === 400 && reset.status === 200 && last.status === 400, [after.status, reset.status, last.status]);
  await sql('UPDATE "user" SET email=?2 WHERE id=?1', ben.id, ben.email).run(); await call(ben, 'auth/login', { email: ben.email, password: PASS });
}
env = { ...base, EMAIL: undefined };
ok('without mail nothing pretends to be sent', (await call(ben, 'auth/email-change', { email: 'b2@example.test', password: PASS })).status === 503);

log(`${results.filter(Boolean).length}/${results.length} aula`);
process.exitCode = results.every(Boolean) ? 0 : 1;
