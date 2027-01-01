// Breaks one rule at a time and expects the contract to fail. A surviving mutant means a rule nobody tests.
// Edits the files in place and always restores them.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const src = f => new URL('../src/' + f, import.meta.url).pathname, run = new URL('./run.mjs', import.meta.url).pathname, aula = new URL('./aula.mjs', import.meta.url).pathname;
const MUTANTS = [
  ['worker.mjs', "request.headers.get('origin') !== url.origin", 'false', 'CSRF origin check'],
  ['worker.mjs', "if (!actor) fail(401, 'authentication_required');", 'if (!actor) return [];', 'login required'],
  ['worker.mjs', 'images = validateInput(body).images;', 'images = body.images;', 'photo validation'],
  ['data.mjs', "+ ')' : 't.aluno_id=?1',", "+ ')' : anyone,", 'student sees only own deliveries'],
  ['data.mjs', "const own = () => 't.user_id=?1';", 'const own = () => anyone;', 'personal data scope'],
  ['data.mjs', 'if (table.mfa && actor.staff && actor.aal < 2)', 'if (false)', 'second factor for class data'],
  ['data.mjs', ' AND NOT EXISTS(SELECT 1 FROM entregas_turma e WHERE e.tarefa_id=t.id)', '', 'keep answered tasks'],
  ['data.mjs', 'if (!cols.every(c => table.cols.includes(c)))', 'if (false)', 'column allowlist'],
  ['auth.mjs', 'AND confirmed=1 AND lastStep<?2 AND secret=?3', 'AND confirmed=1 AND ?2=?2 AND secret=?3', 'a code opens one action', 1],
  ['auth.mjs', 'WHERE userId=?1 AND lastStep<?2 AND secret=?3', 'WHERE userId=?1 AND ?2=?2 AND secret=?3', 'TOTP replay'],
  ['auth.mjs', "    if (mailer(c.env)) {\n      const mark", "    if (false) {\n      const mark", 'first staff access needs the mailbox'],
  ['auth.mjs', " || !await checkPassword(b.password, hash)) fail(401", ') fail(401', 'sign-up link needs the password'],
  ['auth.mjs', 'if (row.suspended_at) return null;', '', 'suspended account'],
  ['auth.mjs', 'Date.now() - new Date(session.createdAt) > STAFF_MS', 'false', 'second factor expires'],
  ['auth.mjs', 'c.waitUntil(refund(c.db, counters));', '', 'successes are not attempts'],
  ['auth.mjs', ".slice(0, 4).join(':')", ".join(':')", 'IPv6 network limit'],
  ['school.mjs', "if (await db.prepare('SELECT 1 x FROM turma_bloqueios WHERE turma_id=?1 AND user_id=?2').bind(klass.id, actor.id).first()) return 'unavailable';", '', 'removed student stays out'],
  ['school.mjs', ' AND EXISTS(SELECT 1 FROM turmas WHERE id=?1 AND professor_id=?3)', ' AND ?3=?3', 'only the class teacher lets people in'],
  ['school.mjs', 'WHERE r.turma_id=?1 AND t.professor_id=?2', 'WHERE r.turma_id=?1 AND ?2=?2', 'requests are seen by the class teacher'],
  ['school.mjs', 'SELECT ?1,?2,?3 WHERE changes()=1 AND EXISTS(SELECT 1 FROM perfis', 'SELECT ?1,?2,?3 WHERE EXISTS(SELECT 1 FROM perfis', 'accept needs a request'],
  ['data.mjs', 'WHERE contador+excluded.contador<=?4 ', 'WHERE ?4>0 ', 'daily write limit'],
  ['data.mjs', 'read: a => a.staff && a.aal === 2 ?', 'read: a => a.staff ?', 'names need the second factor'],
  ['ai.mjs', 'AND neurons+?3<=?4', 'AND ?4>0', 'AI budget per person'],
  ['worker.mjs', "else if (body?.operation === 'practice') fail(400, 'invalid_practice_request');", '', 'no free instructions for the model'],
  ['auth.mjs', ', ipAddress: null, userAgent: null', '', 'no address or browser in sessions'],
  ['auth.mjs', "if (rows.some((r, i) => r.results[0].hits > max[i])) fail(429, 'too_many_attempts');", '', 'login rate limit'],
  ['auth.mjs', 'AND EXISTS(SELECT 1 FROM verification WHERE id=?3 AND expiresAt>?4)', '', 'reset link single use'],
  ['auth.mjs', "c.db.prepare('DELETE FROM session WHERE userId=?1 AND ' + valid)", "c.db.prepare('SELECT ?1 WHERE ' + valid)", 'reset ends sessions'],
  ['auth.mjs', "await c.db.prepare('DELETE FROM session WHERE id=?1').bind(a.sessionId).run();", '', 'old session ends on elevation'],
  ['auth.mjs', 'result.success !== true || result.hostname !== c.url.hostname', 'result.success !== true', 'human check hostname'],
  ['auth.mjs', "catch { fail(503, 'human_check_unavailable'); }", 'catch { return; }', 'human check fails closed'],
  ['auth.mjs', "    if (await c.db.prepare('SELECT 1 x FROM auth_totp WHERE userId=?1 AND confirmed=1').bind(a.id).first()) fail(409, 'already_enrolled');\n", '', 'confirmed factor is fixed'],
  ['school.mjs', 'AND calls<40 AND', 'AND', 'user AI quota'],
  ['school.mjs', "publish: ['approved']", "publish: ['approved', 'draft', 'ai']", 'publish needs approval'],
  ['school.mjs', "AND t.professor_id=?2').bind(id, actor.id)", "AND ?2=?2').bind(id, actor.id)", 'review only own classes'],
  ['school.mjs', 'WHERE attempts<20 ', '', 'join attempt limit'],
  ['school.mjs', "if (!d || !await allows(d.aluno_id, 'school_enabled')) return 'denied';", "if (!d) return 'denied';", 'student consent for school AI'],
  ['ai.mjs', ' AND neurons+?2<=?3', ' AND ?3=?3', 'free budget ceiling'],
  ['ai.mjs', "choice?.finish_reason !== 'stop' || ", '', 'cut-off answers'],
  ['ai.mjs', 'const second = setTimeout(more, slow);', 'const second = 0;', 'second request when the first is stuck'],
  ['ai.mjs', 'if (booked) start(); else', 'start(); if (0)', 'second request needs quota'],
  ['ai.mjs', '!asked && BUSY.test(e?.message)', '!asked', 'only a busy service is asked again'],
  ['school.mjs', "NOT EXISTS(' + running('?4', '?7') + ') AND ", "?4=?4 AND ?7=?7 AND ", 'one practice request at a time'],
  ['ai.mjs', "{ role: 'system', content: RULES }, ", '', 'system rules'],
  ['admin.mjs', "if (actor.role !== 'admin') fail(403, 'denied');", '', 'admin operations'],
  ['admin.mjs', "if (erase && r.role !== 'student') return { state: 'blocked' };", '', 'staff not erased'],
  ['mail.mjs', 'WHERE sent<?2 ', 'WHERE ?2>0 ', 'mail kept for accounts'],
  ['admin.mjs', "if (erase) await c.env.STORAGE?.put('erased/' + r.user_id, at);", '', 'erased people stay erased'],
  ['school.mjs', "if (action === 'publish' && written.meta.changes === 1) await published();", 'await published();', 'pupil told only on publish'],
  ['admin.mjs', "!['student', 'teacher'].includes(b.role)", 'false', 'no admin invites'],
  ['admin.mjs', 'if (CONFIRM.has(name)) await confirmCode(c, actor, body?.code);', '', 'code again before serious actions'],
  ['auth.mjs', "if (student && b.faixa === 'menor' && !i.autorizado_em) fail(403, 'guardian_required');", '', 'minor needs the guardian on record'],
  ['auth.mjs', "    if (c.env.OPEN_SIGNUP !== 'yes') fail(403, 'invite_only');\n", '', 'accounts begin with an invitation'],
  ['school.mjs', "photos ? 'photos_enabled' : 'practice_enabled'", "'practice_enabled'", 'photos have their own permission'],
  ['admin.mjs', 'SELECT ?1,?2,?3,?4,?5,?6 WHERE changes()=1\')\n  .bind(crypto.randomUUID(), actor', 'SELECT ?1,?2,?3,?4,?5,?6 WHERE 1=1\')\n  .bind(crypto.randomUUID(), actor', 'the record holds only what happened'],
  // From here on: caught by aula.mjs.
  ['aula.mjs', "if (actor.staff && actor.aal < 2) fail(403, 'mfa_required');", '', 'second factor for the new routes'],
  ['aula.mjs', 'm.user_id=?1) AND (k.so_para IS NULL OR k.so_para=?1)', 'm.user_id=?1)', 'own mock exam closed to classmates'],
  ['aula.mjs', 'WHERE user_id=?1) AND (k.so_para IS NULL OR k.so_para=?1)', 'WHERE user_id=?1)', 'own mock exam not on the list of classmates'],
  ['data.mjs', "+ ' AND (t.so_para IS NULL OR t.so_para=?1)'", '', 'the same through the older route', 1],
  ['data.mjs', ' AND k.encerrada_em IS NULL AND (k.prazo IS NULL OR k.aceita_atraso=1', ' AND (1 OR k.prazo IS NULL', 'deadline through the older route', 1],
  ['aula.mjs', "'SELECT * FROM turmas WHERE id=?1 AND professor_id=?2'", "'SELECT * FROM turmas WHERE id=?1 AND ?2=?2'", 'class of another teacher'],
  ['aula.mjs', 'WHERE e.id=?1 AND t.professor_id=?2`', 'WHERE e.id=?1 AND ?2=?2`', 'text of another class'],
  ['aula.mjs', 'WHERE k.id=?1 AND t.professor_id=?2 AND', 'WHERE k.id=?1 AND ?2=?2 AND', 'activity of another teacher'],
  ['aula.mjs', 'AND (k.prazo IS NULL OR k.prazo>=${at} OR k.aceita_atraso=1)', '', 'deadline'],
  ['aula.mjs', "if (original.slice(inicio, inicio + trecho.length) !== trecho || ", 'if (', 'remark sits on its text'],
  ['aula.mjs', "if (b.versao !== had) fail(409, 'conflict');", '', 'no publishing over another tab'],
  ['aula.mjs', "ready ? fail(400, 'points_missing') : null", 'null', 'four points before publishing'],
  ['worker.mjs', "if (page && page !== actor.id)", 'if (false)', 'a page of somebody else', 'aula'],
  ['ai.mjs', "|daily free allocation/.test(e?.message)", "|daily free allocation/.test('')", 'the free day of the account is over'],
  ['aula.mjs', "draft.atualizado_em !== base && draft.texto !== texto && (strict", "false && (strict", 'text of another device before delivering'],
  ['aula.mjs', "OR (?9=0 AND (?7 IS NULL OR coalesce(json_extract(escritos.dados,'$.de'),?7)=?7 OR escritos.texto=excluded.texto))", "OR ?9=0 OR ?7 IS NOT NULL", 'older version from another device'],
  ['aula.mjs', "OR (?9=0 AND (?7 IS NULL OR coalesce(json_extract(escritos.dados,'$.de'),?7)=?7", "OR (?9>=0 AND (?7 IS NULL OR coalesce(json_extract(escritos.dados,'$.de'),?7)=?7", 'two tabs of one browser'],
  ['aula.mjs', "(?5=0 AND (?3 IS NULL OR coalesce(json_extract(dados,'$.de'),?3)=?3))", "1=1", 'throwing away a newer draft'],
  ['aula.mjs', "DELETE FROM escritos WHERE changes()=1 AND user_id=?1 AND chave=?2 AND texto=?3", "DELETE FROM escritos WHERE user_id=?1 AND chave=?2", 'a repeat that takes the newer draft'],
  ['aula.mjs', "if (chave.startsWith('correcao') && !(a.staff && await work(c, a, chave.slice(9))))", "if (chave.startsWith('correcao') && !a.staff)", 'versions of remarks of another class'],
  ['aula.mjs', 'AND (?10=0 OR NOT " + unseen + ")', 'AND (?10=?10 OR NOT " + unseen + ")', 'publishing over remarks from another device'],
  ['aula.mjs', ' AND r.rascunho<>?5)', ')', 'the same remarks are no conflict'],
  ['aula.mjs', 'ORDER BY em DESC LIMIT ?4))', 'ORDER BY em DESC LIMIT ?4*9))', 'versions without a limit for one person'],
  ['aula.mjs', 'trimVersions(c, a, chave), q(c, `INSERT INTO escritos', "q(c, 'SELECT 1'), q(c, `INSERT INTO escritos", 'versions a save puts aside, without a limit'],
  ['aula.mjs', "FROM versoes WHERE user_id=?1 AND chave=?2 AND em>?3", 'FROM versoes WHERE ?1=?1 AND chave=?2 AND em>?3', 'versions of somebody else'],
  ['aula.mjs', "AND coalesce(${table.de},?7)<>?7)", 'AND 1=2)', 'keeping the text that was not chosen'],
  ['aula.mjs', "if (outra) await keepVersion(", 'if (false) await keepVersion(', 'keeping a second delivery'],
  ['aula.mjs', "OR (?7=0 AND (?5 IS NULL OR coalesce(correcoes.aparelho,?5)=?5))", "OR 1=1", 'remarks from another device'],
  ['auth.mjs', "DELETE FROM versoes WHERE em<?1", 'DELETE FROM versoes WHERE em<?1 AND 1=2', 'versions leave after 30 days', 1],
  ['aula.mjs', 'if (last?.action !== action || last.created_at < iso(Date.now() - 600000))', 'if (!last)', 'undo only the last own action'],
  ['aula.mjs', "FROM historico WHERE id=?1 AND user_id=?2', uuid(b.texto)", "FROM historico WHERE id=?1 AND ?2=?2', uuid(b.texto)", 'send only own texts'],
  ['aula.mjs', 'beispiel=excluded.beispiel WHERE user_id=excluded.user_id', 'beispiel=excluded.beispiel', 'cards of others'],
  ['auth.mjs', "    await confirmCode(c, a, b.code);\n      const secret", '      const secret', 'new phone needs the present one', 1],
  ['auth.mjs', "|| !await checkPassword(b.current, row?.password)) fail", ') fail', 'password change needs the present one', 1],
  ['admin.mjs', "if (await c.db.prepare('SELECT 1 x FROM turmas WHERE professor_id=?1').bind(u.id).first()) return { state: 'blocked' };", '', 'teacher with classes stays', 1],
  ['auth.mjs', "'DELETE FROM session WHERE userId=?1 AND ' + valid).bind(user.id, id, at)", "'DELETE FROM session WHERE userId=?1').bind(user.id)", 'an ended link signs nobody out', 1],
  ['auth.mjs', `identifier IN(?1,?2) AND EXISTS(SELECT 1 FROM "user" WHERE id=?3 AND email=?4)`, 'identifier IN(?1,?2) AND ?3=?3 AND ?4=?4', 'a taken address changes nothing', 1],
  ['admin.mjs', "to.id, { turma_id: b.id }),\n      c.db.prepare('DELETE FROM ai_class_allowlist WHERE class_id=?1 AND changes()=1')", "to.id, { turma_id: b.id }),\n      c.db.prepare('DELETE FROM ai_class_allowlist WHERE class_id=?1')", 'a transfer that changes nothing', 1],
  ['aula.mjs', ' AND titulo=?4 AND EXISTS(', ' AND ?4 IS NOT NULL AND EXISTS(', 'undo in one class only'],
  ['aula.mjs', 'AND EXISTS(SELECT 1 FROM turma_pedidos WHERE turma_id=?5 AND user_id=?1 AND created_at=?6)', 'AND ?5<>?6', 'a notice goes only with the undo it belongs to', 1],
  ['aula.mjs', ' AND (?3 IS NULL OR criado_em<=?3)', ' AND coalesce(?3,1) IS NOT NULL', 'notices that came in later stay new', 1],
  ['auth.mjs', "    const id = await sha256(cleanToken(b.token));\n    await linkLimit(c);\n    const row = await c.db.prepare(\"SELECT identifier FROM", "    const id = await sha256(cleanToken(b.token));\n    const row = await c.db.prepare(\"SELECT identifier FROM", 'limit on new-password links'],
  ['auth.mjs', '  await linkLimit(c);\n  const row = await c.db.prepare("SELECT v.id token', '  const row = await c.db.prepare("SELECT v.id token', 'limit on invitation links'],
  ['auth.mjs', "limit(c.db, 'link-ip:' + network(c.ip), 300)", "limit(c.db, 'link-ip:', 300)", 'one network alone fills its own limit'],
  ['admin.mjs', "    await limit(c.db, 'invite-mail:' + i.id, 5); // the mailbox belongs to somebody else\n", '', 'one mailbox is not flooded'],
  ['ai.mjs', "if (!Array.isArray(b.images) || !b.images.length) fail(400, 'invalid_images');", '', 'an empty list of photos'],
  ['ai.mjs', "|| !task && b?.enunciado", '', 'a task that is too long'],
  ['ai.mjs', "  if (photo && operation !== 'school_correction') return text.trim();", '', 'a photo is read as text'],
  ['ai.mjs', "await db.prepare('INSERT INTO ai_user_day(user_id,day,calls,tokens) VALUES(?1,?2,0,0) ON CONFLICT DO NOTHING').bind(actor.id, day).run();", '', 'the day changes during a request'],
  ['ai.mjs', 'spent, once),', 'spent),', 'a lost request on the bill of the person'],
  ['ai.mjs', 'day, worst, dayCap(c.env));', 'day, worst, DAILY_NEURONS);', 'the lower budget of the site'],
  ['day.mjs', 'return n > 0 ? Math.min(9000, n) : 0;', 'return Math.min(9000, n || 9000);', 'a budget of zero'],
  ['ai.mjs', 'Math.min(cap / 2, ', 'Math.min(cap, ', 'half of a small budget'],
  ['ai.mjs', "e?.code === 'model_timeout' ? reserved : ", '', 'an answer that never came'],
  ['aula.mjs', "AND em>?3 AND ' + READABLE + ' ORDER", "AND em>?3' + ' ORDER", 'versions of remarks after a class changed hands'],
  ['admin.mjs', "(t === 'versoes' ? ' AND ' + READABLE : '')", "''", 'the same in the download', 1],
  ['school.mjs', 'AND professor_id=?2 AND arquivada_em IS NULL', 'AND professor_id=?2', 'an archived class stays closed', 1],
  ['data.mjs', 'AND o.professor_id=?1 AND o.arquivada_em IS NULL', 'AND o.professor_id=?1', 'no tasks for an archived class', 1],
  ['data.mjs', ' JOIN turmas o ON o.id=k.turma_id AND o.arquivada_em IS NULL', '', 'no texts for an archived class', 1],
  ['admin.mjs', "if (c.env.ALERT_TEST !== 'yes') return { state: 'none' };", '', 'the test warning stays on the staging site'],
  ['admin.mjs', "action='ALERT_TEST' AND created_at>?4", "action='ALERT_TEST' AND created_at<?4", 'one test warning in ten minutes'],
  ['care.mjs', ".replaceAll(env.ALERT_EMAIL, '…')", '', 'no address of the owner in the log'],
  ['admin.mjs', 'FROM turmas WHERE id=?1 AND arquivada_em IS NULL ON CONFLICT', 'FROM turmas WHERE id=?1 ON CONFLICT', 'no school AI for an archived class', 1],
  ['erase.mjs', "rota IN(SELECT '#/correcao/'||id FROM entregas_turma WHERE aluno_id=?1)", '?1 IS NULL', 'names in the notices of the teacher', 1],
  ['auth.mjs', 'identifier IN(?1,?4) AND', 'identifier=?1 AND ?4=?4 AND', 'a reset ends an open change of address', 1],
  ['auth.mjs', "'DELETE FROM verification WHERE identifier IN(?1,?2)')", "'DELETE FROM verification WHERE identifier=?1 AND ?2=?2')", 'so does a new password', 1]
];
const only = process.env.ONLY; // ONLY=aula: the second half alone
if (!only && spawnSync(process.execPath, [run]).status !== 0 || spawnSync(process.execPath, [aula]).status !== 0) { console.log('The unchanged code fails the contract; fix that first.'); process.exit(1); }
let survived = 0, count = 0;
for (const [file, from, to, name, later] of MUTANTS) {
  const test = later || file === 'aula.mjs' ? aula : run;
  if (only && test !== aula) continue;
  count++;
  const path = src(file), original = readFileSync(path, 'utf8');
  if (original.split(from).length !== 2) { console.log('STALE    ' + name); survived++; continue; }
  try {
    writeFileSync(path, original.replace(from, () => to));
    const r = spawnSync(process.execPath, [test], { encoding: 'utf8', timeout: 120000 });
    if (r.status === 0) survived++;
    const first = r.stdout.match(/"failed": \[\s*\{\s*"name": "([^"]+)/)?.[1] || r.stdout.match(/^FAIL (.*)$/m)?.[1]?.slice(0, 90) || 'crashed: ' + r.stderr.split('\n').find(l => /Error/.test(l));
    console.log((r.status === 0 ? 'SURVIVED ' : 'caught   ') + name + (r.status ? '  <- ' + first : ''));
  } finally { writeFileSync(path, original); }
}
console.log(count - survived + '/' + count + ' caught');
process.exit(survived ? 1 : 0);
