// node cloudflare/test/instituicoes.mjs — two invented institutions, and everybody who must not reach the second one trying every route.
//   CODE=<path to another src/worker.mjs>   the same attacks against the code of an older version on the database of today (way back)
//   REAL_D1=1                               on the D1 engine of wrangler instead of plain SQLite, with the migrations applied by wrangler
import app from '../src/worker.mjs';
import { ADMIN } from '../src/admin.mjs';
import { APP } from '../src/aula.mjs';
import { TABLES } from '../src/data.mjs';
import { hashPassword, totpCode, unbase32, iso } from '../src/auth.mjs';
import { ERASE } from '../src/erase.mjs';
import { backup } from '../src/care.mjs';
import { restore } from '../scripts/restore.mjs';
import { localD1, AUTH_SECRET } from './local.mjs';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const old = process.env.CODE && (await import(process.env.CODE)).default, tried = old || app;
const real = process.env.REAL_D1 && await d1();
async function d1() {
  const dir = mkdtempSync(join(tmpdir(), 'd1-')), at = f => fileURLToPath(new URL(f, import.meta.url)), config = join(dir, 'wrangler.json');
  writeFileSync(config, JSON.stringify({ name: 'proof', compatibility_date: '2026-12-25', d1_databases: [{ binding: 'DB', database_name: 'proof', database_id: 'proof', migrations_dir: at('../migrations') }] }));
  execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'proof', '--local', '--config', config, '--persist-to', join(dir, 'state')], { cwd: at('..'), stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CI: '1' } });
  return (await import('wrangler')).getPlatformProxy({ configPath: config, persist: { path: join(dir, 'state/v3') } });
}
const log = console.log, origin = 'https://sprach.test', PASS = 'Senha-inventada-1', DB = real ? real.env.DB : localD1(), mails = [], jobs = [], results = [];
console.log = () => {};
const store = new Map(), STORAGE = { put: async (k, v) => { store.set(k, v); }, delete: async () => {}, list: async () => ({ objects: [] }) };
const env = { DB, AUTH_SECRET, AI_PROVIDER: 'mock', MAIL_FROM: 't@example.test', EMAIL: { send: async m => { mails.push(m); } }, STORAGE };
const ok = (name, pass, detail) => { results.push(!!pass); if (!pass) log('FAIL', name, JSON.stringify(detail)?.slice(0, 500) || ''); };
const sql = (q, ...a) => DB.prepare(q).bind(...a), rows = async (q, ...a) => (await sql(q, ...a).all()).results, one = (q, ...a) => sql(q, ...a).first(), uid = () => crypto.randomUUID();
const refused = async f => { try { await f(); return false; } catch { return true; } };
async function call(site, who, method, path, body) {
  const res = await site.fetch(new Request(origin + '/api/v1/' + path, { method, headers: { 'Content-Type': 'application/json', Origin: origin, Prefer: 'return=representation', ...(who?.cookie ? { Cookie: who.cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, { waitUntil: p => jobs.push(p) });
  const set = res.headers.getSetCookie().pop();
  if (who && set) who.cookie = set.split(';')[0];
  const text = res.status === 204 ? 'null' : await res.text();
  await Promise.allSettled(jobs.splice(0));
  return { status: res.status, text, data: JSON.parse(text) };
}
const post = (who, path, body = {}, site = app) => call(site, who, 'POST', path, body), on = (who, name, body, site) => post(who, 'app/' + name, body, site);
const adm = async (who, name, body = {}, site) => { if (who.secret) { await sql('UPDATE auth_totp SET lastStep=0 WHERE userId=?1', who.id).run(); body = { code: await totpCode(who.secret, Math.floor(Date.now() / 30000)), ...body }; } return post(who, 'admin/' + name, body, site); };
const hash = await hashPassword(PASS);
async function person(name, role = 'student') {
  const p = { id: uid(), name, email: name.toLowerCase().replace(/\W/g, '.') + '@example.test' };
  await sql('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)', p.id, name, p.email, iso()).run();
  await sql("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?1,?2,'credential',?2,?3,?4,?4)", uid(), p.id, hash, iso()).run();
  await sql("INSERT INTO perfis(user_id,nome,role,faixa) VALUES(?1,?2,?3,'adulto')", p.id, name, role).run();
  return enter(p, role !== 'student');
}
async function enter(p, staff) {
  await post(p, 'auth/login', { email: p.email, password: PASS });
  if (staff) {
    await post(p, 'auth/totp-enroll');
    p.secret = unbase32((await post(p, 'auth/totp-enroll', { mailCode: mails.filter(m => m.to === p.email).pop().text.match(/\n(\d{6})\n/)[1] })).data.secret);
    ok('staff of an institution goes nowhere before the second factor', (await on(p, 'painel')).status === 403 && (await post(p, 'admin/users')).status === 403);
    await post(p, 'auth/totp-verify', { code: await totpCode(p.secret, Math.floor(Date.now() / 30000)) });
  }
  return p;
}
const ties = p => rows('SELECT instituicao_id i,papel p,ate FROM vinculos WHERE user_id=?1', p.id);
const tie = async (p, i, papel) => { const id = uid(); await sql('INSERT INTO vinculos(id,user_id,instituicao_id,papel,desde) VALUES(?1,?2,?3,?4,?5)', id, p.id, i, papel, iso()).run(); return id; };
const mailed = (p, part) => mails.filter(m => m.to === (p.email || p) && m.text.includes(part)).pop()?.text.split(part)[1].slice(0, 64);

/* ---------- What exists stays as it is ---------- */
const chefe = await person('Chefe', 'admin'), livre = await person('Livre', 'teacher'), solo = await person('Solo');
const velha = { id: uid(), nome: 'Turma Velha', nivel: 'A2' };
velha.codigo = (await on(livre, 'turma-criar', velha)).data.codigo; await on(solo, 'turma-pedir', { codigo: velha.codigo }); await on(livre, 'responder', { turma: velha.id, aluno: solo.id, aceitar: true });
ok('without institutions nobody is tied to anything', (await one('SELECT (SELECT count(*) FROM vinculos)+(SELECT count(*) FROM turmas WHERE instituicao_id IS NOT NULL) n')).n === 0 && (await on(solo, 'painel')).data.turmas.length === 1);
ok('no route makes an institution or ties people to one', !ADMIN.some(n => /institu|vincul/.test(n) && n !== 'vinculo-encerrar'));

/* ---------- Two institutions ---------- */
const A = uid(), B = uid();
for (const [id, nome, tipo] of [[A, 'Escola Alfa', 'escola'], [B, 'Curso Beta', 'curso']]) await sql('INSERT INTO instituicoes(id,nome,tipo,criado_em) VALUES(?1,?2,?3,?4)', id, nome, tipo, iso()).run();
const admA = await person('Adm Alfa', 'teacher'), admB = await person('Zebra Adm', 'teacher'), profA = await person('Prof Alfa', 'teacher'), profB = await person('Zebra Prof', 'teacher'), colega = await person('Zebra Colega', 'teacher'), duplo = await person('Duplo', 'teacher'), ex = await person('Ex Prof', 'teacher');
const alA = await person('Aluna Alfa'), alB = await person('Zebra Aluna'), pede = await person('Zebra Pede'), exAl = await person('Ex Aluna');
await tie(admA, A, 'admin'); await tie(admB, B, 'admin'); await tie(profA, A, 'teacher'); await tie(profB, B, 'teacher'); await tie(colega, B, 'teacher'); await tie(duplo, A, 'teacher'); await tie(duplo, B, 'teacher'); const exTie = await tie(ex, B, 'teacher');
const k = async (t, nome, more = {}) => { const c = { id: uid(), nome, nivel: 'A2', ...more }, r = await on(t, 'turma-criar', c); return { ...c, ...r.data, status: r.status }; };
const tA = await k(profA, 'Turma Alfa'), tB = await k(ex, 'Turma Zebra'), fecha = await k(profB, 'Zebra Arquivada');
ok('a class belongs to the institution of its teacher, whoever sends what', (await rows('SELECT id,instituicao_id i FROM turmas')).every(t => t.i === { [tA.id]: A, [tB.id]: B, [fecha.id]: B, [velha.id]: null }[t.id]));
ok('with two institutions the teacher says which, and only one of their own', (await k(duplo, 'Turma sem casa')).status === 400 && (await k(duplo, 'Zebra do Duplo', { instituicao: B })).codigo && (await k(profA, 'Turma alheia', { instituicao: B })).status === 403 && (await k(livre, 'Turma alheia', { instituicao: B })).status === 403);
for (const [p, t, prof] of [[alA, tA, profA], [alB, tB, ex], [exAl, tB, ex]]) { await on(p, 'turma-pedir', { codigo: t.codigo }); await on(prof, 'responder', { turma: t.id, aluno: p.id, aceitar: true }); }
ok('the seat in a class ties the pupil to its institution, once', JSON.stringify(await ties(alB)) === JSON.stringify([{ i: B, p: 'student', ate: null }]) && (await ties(pede)).length === 0);
const T = { titulo: 'Zebra Aufgabe', enunciado: 'Zebra: Schreibe.', nivel: 'A2', min_palavras: 0, prazo: null, aceita_atraso: true }, k1 = { ...T, id: uid(), turma: tB.id }, k2 = { ...k1, id: uid() }, k3 = { ...k1, id: uid() }, kA = { ...T, titulo: 'Alfa', enunciado: 'x', id: uid(), turma: tA.id };
for (const t of [k1, k2, k3]) await on(ex, 'atividade-criar', t); await on(profA, 'atividade-criar', kA);
const V = { v: 2, geral: 'Zebra Kommentar', pontos: { conteudo: 3, estrutura: 3, vocabulario: 3, gramatica: 3 }, notas: {}, frases: [] };
for (const [p, t] of [[alB, k1], [alB, k2], [exAl, k1], [exAl, k2]]) await on(p, 'entregar', { tarefa: t.id, texto: 'Zebra Text von ' + p.name });
const d = async (p, t) => (await one('SELECT id FROM entregas_turma WHERE aluno_id=?1 AND tarefa_id=?2', p.id, t.id)).id, e1 = await d(alB, k1), e2 = await d(alB, k2), eX = await d(exAl, k1);
await on(ex, 'correcao-guardar', { id: e1, correcao: V }); await on(ex, 'versao-guardar', { id: uid(), chave: 'correcao:' + e1, texto: 'Zebra alt' }); await on(ex, 'publicar', { id: eX, pedido: uid(), versao: -1, correcao: V });
const hB = uid(), card = uid(), draft = { chave: 'livre', titulo: 'x', texto: 'SEGREDO Entwurf', dados: {} };
await on(alB, 'pratica-guardar', { id: hB, nivel: 'A2', tipo: 'SEGREDO', titulo: 'SEGREDO', texto: 'SEGREDO Text' }); await on(alB, 'cartao-guardar', { id: card, wort: 'SEGREDO', bedeutung: 'SEGREDO' }); await sql("UPDATE vocabulario SET proxima_revisao='2020-01-01'").run(); await on(alB, 'escrito-guardar', draft);
const hist = {}; for (const p of [alA, solo, exAl]) await on(p, 'pratica-guardar', { id: hist[p.id] = uid(), nivel: 'A2', tipo: 'Brief', titulo: 'Brief', texto: 'Mein Text' });

/* ---------- Ending a tie ---------- */
ok('a teacher who still has classes cannot be let go, not even past the route', (await adm(admB, 'vinculo-encerrar', { id: exTie })).data.state === 'blocked' && await refused(() => sql('UPDATE vinculos SET ate=?2 WHERE id=?1', exTie, iso()).run()) && await refused(() => sql('DELETE FROM vinculos WHERE id=?1', exTie).run()));
ok('a class is given only to a teacher of its institution', (await adm(admB, 'class-transfer', { id: tB.id, to: profA.id })).data.state === 'unavailable' && (await adm(chefe, 'class-transfer', { id: tB.id, to: livre.id })).data.state === 'unavailable' && (await adm(chefe, 'class-transfer', { id: velha.id, to: profB.id })).data.state === 'unavailable' && await refused(() => sql('UPDATE turmas SET professor_id=?2 WHERE id=?1', tB.id, profA.id).run()));
const nua = (prof, i) => refused(() => sql("INSERT INTO turmas(id,professor_id,nome,codigo,instituicao_id) VALUES(?1,?2,'x','QQQ222',?3)", uid(), prof.id, i).run());
ok('nor does one begin outside, not even past the route', await nua(profA, B) && await nua(livre, B) && await nua(profA, null));
ok('and never leaves it', await refused(() => sql('UPDATE turmas SET instituicao_id=?2 WHERE id=?1', tB.id, A).run()) && await refused(() => sql('UPDATE turmas SET instituicao_id=NULL WHERE id=?1', tB.id).run()) && await refused(() => sql('UPDATE turmas SET instituicao_id=?2 WHERE id=?1', velha.id, A).run()));
ok('the class changes hands inside', (await adm(admB, 'class-transfer', { id: tB.id, to: profB.id })).data.state === 'saved');
ok('the teacher before keeps no notice about it', !/Zebra/.test((await on(ex, 'avisos')).text));
ok('then the tie ends, once', (await adm(admB, 'vinculo-encerrar', { id: exTie })).data.state === 'saved' && (await adm(admB, 'vinculo-encerrar', { id: exTie })).data.state === 'unavailable' && (await one("SELECT count(*) n FROM audit_logs WHERE action='TIE_END' AND target_user_id=?1", ex.id)).n === 1);
ok('an ended tie stays history', await refused(() => sql('UPDATE vinculos SET ate=NULL WHERE id=?1', exTie).run()));
const exAlTie = (await one('SELECT id FROM vinculos WHERE user_id=?1', exAl.id)).id;
{ // all of it or nothing
  await sql("CREATE TRIGGER quebra BEFORE INSERT ON audit_logs WHEN NEW.action='TIE_END' BEGIN SELECT RAISE(ABORT,'no room'); END").run();
  const r = await adm(admB, 'vinculo-encerrar', { id: exAlTie }); await sql('DROP TRIGGER quebra').run();
  ok('when the record cannot be written nothing ends and the seat stays', r.status === 503 && (await ties(exAl))[0].ate === null && (await one('SELECT count(*) n FROM turma_membros WHERE user_id=?1', exAl.id)).n === 1, r);
}
ok('a pupil who leaves the institution leaves its classes at once, keeps the texts and the account', (await adm(admB, 'vinculo-encerrar', { id: exAlTie })).data.state === 'saved' && (await one('SELECT count(*) n FROM turma_membros WHERE user_id=?1', exAl.id)).n === 0 && (await on(exAl, 'painel')).data.turmas.length === 0 && (await on(exAl, 'tarefa', { id: k1.id })).data.texto?.includes('Zebra') && (await on(exAl, 'progresso')).data.textos.length === 3);
ok('nothing new of the class reaches them', (await on(exAl, 'tarefa', { id: k3.id })).status === 404 && (await on(exAl, 'entregar', { tarefa: k3.id, texto: 'x' })).status === 404 && (await on(exAl, 'pedir-retorno', { texto: hist[exAl.id], turma: tB.id })).status === 404);
await on(pede, 'turma-pedir', { codigo: tB.codigo }); await adm(admB, 'class-archive', { id: fecha.id });
const inv = (await adm(admB, 'invite', { email: 'zebra.nova@example.test', role: 'student' })).data.id, tieB = (await one('SELECT id FROM vinculos WHERE user_id=?1', alB.id)).id, tieP = (await one("SELECT id FROM vinculos WHERE user_id=?1 AND papel='teacher'", profB.id)).id;

/* ---------- Everybody else against every route ---------- */
const novo = uid, id1 = { p_turma: tB.id, p_user: pede.id, p_accept: true }, cls = { id: uid(), professor_id: null, nome: 'x', codigo: 'XYZ789' };
const ADMINS = { users: { query: 'zebra' }, user: { id: alB.id }, invite: { email: 'zebra.outra@example.test', role: 'teacher', instituicao: B }, invites: {}, 'invite-resend': { id: inv }, 'invite-cancel': { id: inv }, 'invite-guardian': { id: inv, who: 'x', day: iso().slice(0, 10) }, link: { id: alB.id }, suspend: { id: alB.id, on: true, reason: 'x' }, 'factor-reset': { id: profB.id, checked: true }, role: { id: pede.id, from: 'student', to: 'teacher' }, email: { id: alB.id, email: 'x@example.test', checked: true }, 'close-account': { id: colega.id }, 'vinculo-encerrar': { id: tieB }, teachers: {}, class: { id: tB.id }, 'class-archive': { id: tB.id }, 'class-reopen': { id: fecha.id, to: profB.id }, 'class-transfer': { id: tB.id, to: colega.id }, log: {}, 'alert-test': {}, requests: {}, 'close-request': { id: uid(), action: 'complete' }, classes: {}, report: {}, 'class-ai': { id: tB.id, enabled: true } };
const ALL = { versoes: { chave: 'correcao:' + e1 }, 'versao-guardar': { id: novo(), chave: 'correcao:' + e1, texto: 'x' }, avisos: {}, 'avisos-vistos': {}, conta: {}, 'perfil-guardar': null, 'ia-guardar': { pratica: false, fotos: false, escola: false }, 'exclusao-pedir': {}, 'exclusao-cancelar': {} };
const TEACHER = { painel: {}, entrega: { id: e1 }, 'correcao-guardar': { id: e1, correcao: { ...V, geral: 'neu' } }, publicar: { id: e1, pedido: novo(), versao: -1, correcao: V }, devolver: { id: e2, recado: 'x' }, 'turma-criar': null, turma: { id: tB.id }, 'turma-codigo': { id: tB.id, acao: 'rotate' }, responder: { turma: tB.id, aluno: pede.id, aceitar: true }, desfazer: { turma: tB.id, aluno: pede.id, acao: 'recusar' }, aluno: { turma: tB.id, aluno: alB.id }, 'aluno-tirar': { turma: tB.id, aluno: alB.id }, 'aluno-senha': { turma: tB.id, aluno: alB.id }, 'atividade-criar': { ...k1, id: novo() }, atividade: { id: k1.id }, 'atividade-prazo': { id: k1.id, prazo: iso(Date.now() + 9e8), aceita_atraso: false }, 'atividade-texto': { id: k3.id, titulo: 'x', enunciado: 'x' }, 'atividade-encerrar': { id: k1.id, encerrar: true }, 'atividade-apagar': { id: k3.id }, analise: { turma: tB.id } };
const PUPIL = { painel: {}, tarefa: { id: k1.id, lido: true }, entregar: { tarefa: k3.id, texto: 'x' }, 'pedir-retorno': { texto: null, turma: tB.id }, escrito: { chave: 'livre' }, 'escrito-guardar': null, 'escrito-apagar': { chave: 'livre' }, 'pratica-guardar': { id: hB, nivel: 'A2', tipo: 'x', titulo: 'x', texto: 'x' }, 'pratica-avaliar': { id: hB, autoavaliacao: {} }, progresso: {}, texto: { id: hB }, cartoes: {}, 'cartao-guardar': { id: card, wort: 'x', bedeutung: 'x' }, 'cartao-excluir': { id: card }, 'cartao-rever': { id: card, como: 'lembrei' }, 'turma-pedir': null, 'turma-cancelar': { turma: tB.id }, 'turma-sair': { turma: tB.id } }; // asking for a place with the code of the class is open to everybody: null, tested apart
const CALLS = { sprach_join_class: null, sprach_class_requests: { p_turma: tB.id }, sprach_answer_request: id1, sprach_remove_member: { p_class: tB.id, p_member: alB.id }, sprach_class_access: { p_class: tB.id, p_action: 'rotate' } };
const WRITES = [['POST', 'turmas', cls], ['POST', 'aufgabas_turma', { id: novo(), turma_id: tB.id, niveau: 'A2', aufgabenstellung: 'x' }], ['POST', 'entregas_turma', { tarefa_id: k3.id, turma_id: tB.id, aluno_id: alB.id, aluno_email: null, texto: 'x', status: 'enviada' }], ['DELETE', 'aufgabas_turma?id=eq.' + k3.id], ['DELETE', 'rascunhos?user_id=eq.' + alB.id], ['PATCH', 'vocabulario?id=eq.' + card, { intervalo_dias: 9 }]];
const AI = [{ operation: 'school_review', delivery_id: e1, action: 'read' }, { operation: 'school_review', delivery_id: e1, action: 'start', confirm: true }, { operation: 'school_status', delivery_id: e1 }, { operation: 'school_recovery', delivery_id: e1, confirm: true }, { operation: 'school_correction', delivery_id: e1, max_tokens: 5000 }, { operation: 'assignment_generation', class_id: tB.id, prompt: 'x', max_tokens: 500 }];
for (const [name, have, want] of [['admin', ADMINS, ADMIN], ['all', ALL, APP.all], ['teacher', TEACHER, APP.teacher], ['pupil', PUPIL, APP.pupil], ['rpc', CALLS, readFileSync(new URL('../src/worker.mjs', import.meta.url), 'utf8').match(/^  (?:async )?sprach_\w+(?=[:(])/gm).map(x => x.replace(/^ +(async )?/, ''))]]) ok('no route of ' + name + ' is missing here: a new one must be tried too', want.every(n => Object.hasOwn(have, n)) && Object.keys(have).every(n => want.includes(n)), want.filter(n => !Object.hasOwn(have, n)));
function routes(p) {
  const fill = (n, b) => n === 'pedir-retorno' ? { ...b, texto: hist[p.id] || hB } : b;
  return [...Object.entries(ADMINS).map(([n, b]) => ['admin/' + n, site => adm(p, n, b, site)]), ...Object.entries({ ...PUPIL, ...TEACHER, ...ALL }).filter(x => x[1]).map(([n, b]) => ['app/' + n, site => on(p, n, fill(n, b), site)]),
    ...Object.entries(CALLS).filter(x => x[1]).map(([n, b]) => ['rpc/' + n, site => post(p, 'rpc/' + n, b, site)]), ...Object.keys(TABLES).map(n => ['GET ' + n, site => call(site, p, 'GET', n)]),
    ...WRITES.map(([m, path, b]) => [m + ' ' + path.split('?')[0], site => call(site, p, m, path, b && { ...b, ...(b.professor_id === null ? { professor_id: profB.id } : {}) })]), ...AI.map(b => ['ai/' + b.operation + '/' + (b.action || ''), site => post(p, 'ai', { request_id: uid(), ...b }, site)]), ['export', site => call(site, p, 'GET', 'export')]];
}
// Everything in the database that belongs to the second institution or to its people.
const MARKS = [B, tB.id, fecha.id, k1.id, k2.id, k3.id, e1, e2, eX, inv, hB, card, alB.id, profB.id, admB.id, colega.id, pede.id], noise = ['auth_rate', 'uso_diario', 'mail_day', 'session', 'verification', 'auth_totp'];
const names = (await rows("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%'")).map(r => r.name);
const dump = async () => { const all = await DB.batch(names.map(n => sql(`SELECT * FROM "${n}"`))); return Object.fromEntries(names.map((n, i) => [n, all[i].results])); };
const theirs = all => names.filter(n => !noise.includes(n)).flatMap(n => all[n].map(r => n + JSON.stringify(r)).filter(r => MARKS.some(m => r.includes(m)) || /zebra|SEGREDO/i.test(r))).sort().join('\n');
const rules = await rows("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name");
const order = [], parents = {}; for (const n of names) parents[n] = (await rows(`PRAGMA foreign_key_list("${n}")`)).map(f => f.table).filter(t => t !== n);
const visit = n => { if (!order.includes(n)) { parents[n].forEach(visit); order.push(n); } }; names.forEach(visit);
async function back(all) { // the database as it was: parents first, no rules while the rows go in
  await DB.batch([...rules.map(r => sql(`DROP TRIGGER "${r.name}"`)), ...[...order].reverse().map(n => sql(`DELETE FROM "${n}"`)), ...order.flatMap(n => all[n].map(r => { const c = Object.keys(r); return sql(`INSERT INTO "${n}"(${c.map(x => `"${x}"`)}) VALUES(${c.map((_, i) => '?' + (i + 1))})`, ...Object.values(r)); })), ...rules.map(r => sql(r.sql))]);
}
const start = await dump(), before = theirs(start); let count = 0;
for (const [who, p] of Object.entries({ 'administrator of the other institution': admA, 'teacher of the other institution': profA, 'pupil of the other institution': alA, 'teacher without institution': livre, 'pupil on their own': solo, 'teacher whose tie ended': ex, 'teacher of both, not of this class': duplo })) {
  mails.length = 0; const bad = [];
  for (const [n, go] of routes(p)) {
    await sql('DELETE FROM auth_rate').run(); count++;
    const r = await go(tried);
    if (/zebra|SEGREDO/i.test(r.text) && !(p === duplo && /^(app\/painel|GET turmas|export)$/.test(n) && !/Zebra (Aluna|Pede|Text|Aufgabe)|Turma Zebra/.test(r.text))) bad.push(['read', n, r.status, r.text.slice(0, 120)]); // `duplo` has a class of their own there
    if (theirs(await dump()) !== before) { bad.push(['wrote', n, r.status]); await back(start); }
  }
  const letters = mails.filter(m => /zebra/.test(m.to)).map(m => m.to + ' ' + m.subject);
  ok((old ? 'older code: ' : '') + who + ' reads and changes nothing', !bad.length && !letters.length, [...bad, ...letters]);
  await back(start);
}
if (old) { // what the older code must still do for those who belong here
  const r = await on(profB, 'turma', { id: tB.id }, old), yes = await on(profB, 'responder', { turma: tB.id, aluno: pede.id, aceitar: true }, old);
  ok('older code: the teacher goes on working, and the tie of a new pupil is made', r.data.alunos?.length === 1 && yes.status === 200 && (await ties(pede)).length === 1, [r.status, yes.data]);
  ok('older code: an administrator of an institution is a teacher and nothing more', (await adm(admB, 'users', {}, old)).status === 403);
  ok('older code: the site administrator cannot give a class away from its institution', (await adm(chefe, 'class-transfer', { id: tB.id, to: profA.id }, old)).data.state !== 'saved' && (await one('SELECT professor_id p FROM turmas WHERE id=?1', tB.id)).p === profB.id);
  ok('older code: nor take the second factor away from staff of an institution', (await adm(chefe, 'role', { id: profB.id, from: 'teacher', to: 'student' }, old)).data.state !== 'changed' && (await adm(chefe, 'role', { id: admB.id, from: 'teacher', to: 'student' }, old)).data.state !== 'changed');
  ok('older code: a teacher of an institution makes no class outside it', (await on(profB, 'turma-criar', { id: uid(), nome: 'Zebra fora', nivel: 'A2' }, old)).status >= 400 && (await one("SELECT count(*) n FROM turmas WHERE nome='Zebra fora'")).n === 0);
  ok('older code: the model stays off without a budget', (await post(alB, 'practice', { texto: 'x' }, old)).status !== 200);
} else {
  /* ---------- The same routes work for those who belong here, or the attacks prove nothing ---------- */
  const works = [], secret = [];
  const good = [[admB, ['users', 'user', 'invites', 'invite-resend', 'invite-cancel', 'invite-guardian', 'teachers', 'class', 'class-archive', 'class-reopen', 'class-transfer', 'log', 'classes', 'vinculo-encerrar', 'invite'].map(n => 'admin/' + n)], [profB, [...Object.keys(TEACHER).filter(n => TEACHER[n] && n !== 'desfazer').map(n => 'app/' + n), 'rpc/sprach_class_requests', 'rpc/sprach_answer_request', 'rpc/sprach_remove_member', 'rpc/sprach_class_access', 'GET turmas', 'GET entregas_turma', 'GET turma_membros', 'POST aufgabas_turma', 'DELETE aufgabas_turma', 'ai/school_review/start']], [alB, ['app/tarefa', 'app/entregar', 'app/texto', 'app/cartoes', 'app/cartao-rever', 'app/progresso', 'app/turma-sair', 'POST entregas_turma', 'PATCH vocabulario', 'export']]];
  for (const [p, want] of good) for (const [n, go] of routes(p)) {
    await sql('DELETE FROM auth_rate').run(); const r = await go(app), moved = theirs(await dump()) !== before; if (moved) await back(start);
    if (want.includes(n) && !(r.status < 300 && (moved || MARKS.some(m => r.text.includes(m)) || /zebra|SEGREDO|"total"|"state":"ready"|"ok":true/i.test(r.text)))) works.push([p.name, n, r.status, r.text.slice(0, 100)]);
    if (p !== alB && /SEGREDO/.test(r.text)) secret.push([p.name, n]);
  }
  for (const [n, go] of routes(chefe)) { await sql('DELETE FROM auth_rate').run(); if (/SEGREDO|Zebra (Text|Kommentar)/.test((await go(app)).text)) secret.push(['Chefe', n]); await back(start); }
  ok('the people of the institution can do all of it', !works.length, works);
  ok('what a pupil studies on their own is seen by nobody else, whatever their role', !secret.length, secret);

  /* ---------- An administrator of an institution ---------- */
  const seen = (await adm(admB, 'users')).data.contas;
  ok('sees the people of the institution only, and not when they study', seen.length === 5 && seen.every(u => /^Zebra|Duplo/.test(u.name) && u.ultima_entrada === null), seen.map(u => u.name));
  ok('and of a person in both, only the own side', (await adm(admB, 'user', { id: duplo.id })).data.vinculos.every(v => v.instituicao === 'Curso Beta') && (await adm(admA, 'user', { id: duplo.id })).data.turmas.length === 0);
  ok('cannot make an administrator, by any door', (await adm(admB, 'invite', { email: 'n@example.test', role: 'admin' })).status === 400 && (await adm(admB, 'role', { id: alB.id, from: 'student', to: 'teacher' })).status === 403 && await refused(() => tie(alB, B, 'admin')) && await refused(() => tie(alB, B, 'teacher')));
  const own = (await one("SELECT id FROM vinculos WHERE user_id=?1 AND papel='admin'", admB.id)).id; const outro = await tie(colega, B, 'admin');
  ok('cannot end the tie of an administrator, nor the own one', (await adm(admB, 'vinculo-encerrar', { id: own })).data.state === 'unavailable' && (await adm(admB, 'vinculo-encerrar', { id: outro })).data.state === 'unavailable');
  ok('is asked for the six digits again', (await post(admB, 'admin/vinculo-encerrar', { id: tieB })).status === 400 && (await ties(alB))[0].ate === null);
  ok('the administrator of the site ends it, and the next request is refused', (await adm(chefe, 'vinculo-encerrar', { id: own })).data.state === 'saved' && (await adm(admB, 'users')).status === 403);
  await back(start);
  ok('a staff account cannot become one without second factor while tied', (await adm(chefe, 'role', { id: colega.id, from: 'teacher', to: 'student' })).data.state === 'blocked' && await refused(() => sql("UPDATE perfis SET role='student' WHERE user_id=?1", colega.id).run()));
  const two = (await Promise.all([1, 2].map(() => adm(admB, 'vinculo-encerrar', { id: tieB })))).map(r => r.data.state || r.data.error).sort();
  ok('two at once end it once', (await one("SELECT count(*) n FROM audit_logs WHERE action='TIE_END' AND target_user_id=?1", alB.id)).n === 1, two);
  await back(start);

  /* ---------- Invitations ---------- */
  const invited = async (p, role, by = admB) => { mails.length = 0; const r = await adm(by, 'invite', { email: p.email || p, role }); return { ...r.data, token: mailed(p, '#token=') }; }, accept = (who, token, more = {}) => post(who, 'auth/invite-accept', { token, name: 'Nova', password: PASS, faixa: 'adulto', ...more });
  let i = await invited('nova@example.test', 'student'), nova = {};
  ok('an invitation of an institution makes account and tie together', (await accept(nova, i.token)).status === 200 && (await rows("SELECT v.instituicao_id i,v.papel p FROM vinculos v JOIN \"user\" u ON u.id=v.user_id WHERE u.email='nova@example.test'")).map(v => v.i + v.p).join() === B + 'student');
  i = await invited(solo, 'student');
  ok('inviting somebody with an account says nothing about it', i.state === 'mailed' && !!i.token && (await invited(solo, 'student')).error === 'conflict' && !!(await invited(solo, 'student', admA)).token);
  i.token = (await adm(admB, 'invite-resend', { id: i.id }), mailed(solo, '#token='));
  ok('the link alone ties nobody, nor does another person', (await accept({}, i.token)).data.error === 'account_exists' && (await accept(alA, i.token)).status === 409 && (await ties(solo)).length === 0);
  ok('signed in, the person accepts and keeps the account', (await accept(solo, i.token)).status === 200 && (await ties(solo)).length === 1 && (await one('SELECT count(*) n FROM "user" WHERE email=?1', solo.email)).n === 1 && (await accept(solo, i.token)).status === 400 && (await on(solo, 'progresso')).data.textos.length === 1);
  i = await invited(alA, 'teacher');
  ok('an invitation does not turn a pupil into a teacher', (await accept(alA, i.token)).status === 409 && (await one('SELECT role r FROM perfis WHERE user_id=?1', alA.id)).r === 'student');
  await sql("UPDATE perfis SET faixa='menor' WHERE user_id=?1", pede.id).run(); i = await invited(pede, 'student');
  ok('a minor needs the guardian on record also with an account', (await accept(pede, i.token)).status === 403 && (await ties(pede)).length === 0);
  await back(start);
  i = await invited(livre, 'teacher');
  ok('a teacher accepts only with the second factor, and the old class stays as it was', (await sql('UPDATE session SET aal=1 WHERE userId=?1', livre.id).run(), (await accept(livre, i.token)).status) === 403 && (await sql('UPDATE session SET aal=2 WHERE userId=?1', livre.id).run(), (await accept(livre, i.token)).status) === 200 && (await on(livre, 'turma', { id: velha.id })).status === 200 && (await k(livre, 'Nova')).status === 200 && (await one("SELECT instituicao_id i FROM turmas WHERE nome='Nova'")).i === B && (await call(app, livre, 'POST', 'turmas', { ...cls, id: uid(), professor_id: livre.id })).status === 403);
  await back(start);

  /* ---------- Undo, leaving, erasing, copying ---------- */
  await on(profB, 'responder', { turma: tB.id, aluno: pede.id, aceitar: true }); const had = (await ties(pede)).length;
  ok('taking an acceptance back takes the tie back', had === 1 && (await on(profB, 'desfazer', { turma: tB.id, aluno: pede.id, acao: 'aceitar' })).status === 200 && (await ties(pede)).length === 0);
  ok('the download has the own ties', JSON.stringify((await call(app, exAl, 'GET', 'export')).data.vinculos.map(v => [v.instituicao, v.papel, !!v.ate])) === JSON.stringify([['Curso Beta', 'student', true]]));
  await backup(env); const copy = JSON.parse([...store.values()].pop()), again = restore(copy).db;
  ok('a copy comes back with every row and every rule', again.prepare('SELECT count(*) n FROM vinculos').get().n === start.vinculos.length && again.prepare("SELECT count(*) n FROM sqlite_master WHERE type='trigger'").get().n === rules.length && await refused(async () => again.exec(`UPDATE vinculos SET ate='9999' WHERE id='${tieP}'`)));
  for (const q of ERASE) await sql('DELETE FROM ' + q, alB.id).run();
  ok('erasing a person leaves no tie behind, and no reference broken', (await ties(alB)).length === 0 && (await rows('PRAGMA foreign_key_check')).length === 0);
  await back(start);
}
{ // a database full of work gets the migration: every row stays as it was, and nobody is tied
  const db = new DatabaseSync(':memory:'), dir = new URL('../migrations/', import.meta.url), files = readdirSync(dir).sort(), read = f => readFileSync(new URL(f, dir), 'utf8'), ours = names.filter(n => !['instituicoes', 'vinculos'].includes(n));
  for (const f of files.filter(f => f < '0009')) db.exec(read(f));
  db.exec('PRAGMA foreign_keys=OFF');
  for (const n of ours) { db.exec(`DELETE FROM "${n}"`); for (const { instituicao_id: _, ...r } of start[n]) db.prepare(`INSERT INTO "${n}"(${Object.keys(r).map(c => `"${c}"`)}) VALUES(${Object.keys(r).map(() => '?')})`).run(...Object.values(r)); }
  const all = () => JSON.stringify(ours.map(n => db.prepare(`SELECT * FROM "${n}"`).all().map(({ instituicao_id: x, ...r }) => x ? 'tied' : JSON.stringify(r)).sort())), was = all();
  db.exec('PRAGMA foreign_keys=ON'); db.exec(read('0009_institutions.sql'));
  ok('the migration changes no row that exists', start.entregas_turma.length === 4 && all() === was && db.prepare('SELECT count(*) n FROM vinculos').get().n === 0 && !db.prepare('PRAGMA foreign_key_check').all().length && db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok');
}
// Whatever happened above, the rule holds for every row.
ok('every class has its teacher inside, every seat its pupil', (await one(`SELECT (SELECT count(*) FROM turmas t WHERE instituicao_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM vinculos v WHERE v.user_id=t.professor_id AND v.instituicao_id=t.instituicao_id AND v.papel='teacher' AND v.ate IS NULL))+(SELECT count(*) FROM turma_membros m JOIN turmas t ON t.id=m.turma_id WHERE t.instituicao_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM vinculos v WHERE v.user_id=m.user_id AND v.instituicao_id=t.instituicao_id AND v.papel='student' AND v.ate IS NULL)) n`)).n === 0);
log(results.filter(Boolean).length + '/' + results.length + ' institutions, ' + count + ' attempts from outside' + (old ? ', older code' : '') + (real ? ', D1 engine' : ''));
await real?.dispose();
process.exit(results.every(Boolean) ? 0 : 1);
