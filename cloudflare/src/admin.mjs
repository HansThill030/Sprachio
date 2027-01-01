// Personal data export, and the admin operations that used to need direct database access.
import { askEmail, confirmCode, fail, limit, putToken } from './auth.mjs';
import { tellOwner } from './care.mjs';
import { iso } from './day.mjs';
import { ERASE } from './erase.mjs';
import { deliver, mailer, sendMail } from './mail.mjs';
import { changeRole, home, inside, mayTeach, runsOne, tiedTo } from './school.mjs';
import { UUID } from './data.mjs';
import { READABLE } from './aula.mjs';

const OWN = { escritos: 'user_id', versoes: 'user_id', avisos: 'user_id', perfis: 'user_id', turma_membros: 'user_id', turma_pedidos: 'user_id', turma_bloqueios: 'user_id', correcoes: 'autor_id', entregas_turma: 'aluno_id', historico: 'user_id', erros_aprendizagem: 'user_id', vocabulario: 'user_id', rascunhos: 'user_id', privacy_preferences: 'user_id', privacy_events: 'user_id', privacy_requests: 'user_id', ai_reservations: 'user_id' };

// Feedback quotes the pupils: it goes along only while the class is the teacher's.
const taught = d => `EXISTS(SELECT 1 FROM entregas_turma e JOIN turmas t ON t.id=e.turma_id WHERE e.id=${d} AND t.professor_id=?1)`;
export async function exportData(c, actor) {
  if (actor.staff && actor.aal < 2) fail(403, 'mfa_required');
  const names = Object.keys(OWN);
  const rows = await c.db.batch([
    c.db.prepare('SELECT id,name,email,emailVerified,createdAt FROM "user" WHERE id=?1').bind(actor.id),
    ...names.map(t => c.db.prepare('SELECT * FROM ' + t + ' WHERE ' + OWN[t] + '=?1' + ({ versoes: ' AND ' + READABLE, correcoes: ' AND ' + taught('correcoes.entrega_id') }[t] || '')).bind(actor.id)),
    // What happened to the account and when; who else took part is not theirs to receive.
    c.db.prepare('SELECT action,created_at,actor_id=?1 por_mim FROM audit_logs WHERE target_user_id=?1 OR actor_id=?1 ORDER BY created_at').bind(actor.id),
    c.db.prepare('SELECT s.delivery_id,s.state,s.created_at,s.closed_at FROM ai_school_attempts s JOIN entregas_turma e ON e.id=s.delivery_id WHERE e.aluno_id=?1').bind(actor.id),
    c.db.prepare('SELECT k.id,k.turma_id,k.titulo,k.aufgabenstellung,k.created_at FROM aufgabas_turma k JOIN turmas t ON t.id=k.turma_id WHERE t.professor_id=?1').bind(actor.id),
    c.db.prepare("SELECT delivery_id,version,feedback,created_at FROM ai_school_review_versions WHERE actor_id=?1 AND state='published' AND " + taught('delivery_id')).bind(actor.id),
    c.db.prepare('SELECT id,nome,created_at FROM turmas WHERE professor_id=?1').bind(actor.id),
    c.db.prepare('SELECT i.nome instituicao,v.papel,v.desde,v.ate FROM vinculos v JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.user_id=?1 ORDER BY v.desde').bind(actor.id)
  ]);
  // closed_by names a member of staff, not the person asking.
  return { gerado_em: iso(), conta: rows[0].results[0], ...Object.fromEntries(names.map((t, i) => [t, rows[i + 1].results.map(({ closed_by, ...r }) => r)])), vinculos: rows.at(-1).results, turmas_criadas: rows.at(-2).results, retornos_publicados: rows.at(-3).results, atividades_criadas: rows.at(-4).results, rascunhos_automaticos: rows.at(-5).results, registro: rows.at(-6).results.map(r => ({ ...r, por_mim: !!r.por_mim })) };
}

// A new link each time; the one before stops working.
async function sendInvite(c, id, email) {
  const until = iso(Date.now() + 72 * 3600000);
  await c.db.batch([c.db.prepare('DELETE FROM verification WHERE identifier=?1').bind('invite:' + id), c.db.prepare('UPDATE convites SET vence_em=?2 WHERE id=?1').bind(id, until)]);
  const link = c.url.origin + '/convite#token=' + await putToken(c.db, 'invite:' + id, '', 72 * 3600000);
  return await deliver(c, email, 'invite', link) ? { state: 'mailed' } : { state: 'link', link };
}
const log = (db, actor, action, target, metadata) => db.prepare('INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) VALUES(?1,?2,?3,?4,?5,?6)')
  .bind(crypto.randomUUID(), actor, action, target, JSON.stringify(metadata), iso());

// Right after the statement it tells about: the record holds what happened, not what was tried.
const logDone = (db, actor, action, target, metadata) => db.prepare('INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,?3,?4,?5,?6 WHERE changes()=1')
  .bind(crypto.randomUUID(), actor, action, target, JSON.stringify(metadata), iso());

// Asked again for the six digits: what cannot be taken back easily, or what others could trick the administrator into.
const CONFIRM = new Set(['invite-cancel', 'invite-guardian', 'link', 'suspend', 'factor-reset', 'role', 'email', 'close-account', 'class-transfer', 'class-archive', 'class-reopen', 'close-request', 'vinculo-encerrar']);
// What the administrator of one institution may do, always inside it. The rest belongs to the administrator of the site.
const INSTITUTION = new Set(['users', 'user', 'invite', 'invites', 'invite-resend', 'invite-cancel', 'invite-guardian', 'teachers', 'classes', 'class', 'class-archive', 'class-reopen', 'class-transfer', 'vinculo-encerrar', 'log']);
const cleanEmail = v => { const e = typeof v === 'string' ? v.trim().toLowerCase() : ''; return e.length <= 254 && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e) ? e : fail(400, 'invalid_email'); };
const said = (v, max) => typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : fail(400, 'invalid_field');
const theId = v => UUID.test(v || '') ? v : fail(400, 'invalid_field');
const STAFF = "p.role IN('teacher','admin') AND p.suspended_at IS NULL AND EXISTS(SELECT 1 FROM auth_totp f WHERE f.userId=u.id AND f.confirmed=1)";

const operations = {
  async users(c, a, b) {
    const text = typeof b.query === 'string' ? b.query.trim().toLowerCase().slice(0, 100) : '', page = Number.isInteger(b.page) && b.page >= 0 && b.page < 1000 ? b.page : 0;
    const only = { alunos: " AND p.role='student'", equipe: " AND p.role<>'student'", suspensas: ' AND p.suspended_at IS NOT NULL' }[b.filter] || '';
    const where = "(instr(lower(u.name)||char(10)||u.email,?1)>0 OR ?1='')" + only + ' AND ' + tiedTo(a, 'u.id'), site = a.role === 'admin';
    const [list, count] = await c.db.batch([
      c.db.prepare('SELECT u.id,u.name,u.email,p.role,' + (site ? 'p.ultima_entrada' : 'NULL ultima_entrada') + ',p.suspended_at IS NOT NULL suspended,EXISTS(SELECT 1 FROM auth_totp f WHERE f.userId=u.id AND f.confirmed=1) factor FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE ' + where + ' ORDER BY u.name COLLATE NOCASE,u.id LIMIT 25 OFFSET ?2').bind(text, page * 25),
      c.db.prepare('SELECT count(*) n FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE ' + where).bind(text)
    ]);
    return { contas: list.results, total: count.results[0].n };
  },
  async user(c, a, b) {
    const id = theId(b.id), site = a.role === 'admin'; // when somebody studies on their own is no business of the institution
    const [u, classes, last, ties] = await c.db.batch([
      c.db.prepare('SELECT u.id,u.name,u.email,p.role,' + (site ? 'p.ultima_entrada' : 'NULL ultima_entrada') + ',p.suspended_at,EXISTS(SELECT 1 FROM auth_totp f WHERE f.userId=u.id AND f.confirmed=1) factor,EXISTS(SELECT 1 FROM account WHERE userId=u.id AND password IS NOT NULL) password FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?1 AND ' + tiedTo(a, 'u.id')).bind(id),
      c.db.prepare('SELECT t.id,t.nome,t.professor_id=?1 dona FROM turmas t WHERE t.arquivada_em IS NULL AND (t.professor_id=?1 OR EXISTS(SELECT 1 FROM turma_membros m WHERE m.turma_id=t.id AND m.user_id=?1)) AND ' + inside(a, 't.instituicao_id') + ' ORDER BY t.nome').bind(id),
      c.db.prepare('SELECT action,metadata,created_at FROM audit_logs WHERE target_user_id=?1 AND ?2 ORDER BY created_at DESC LIMIT 1').bind(id, Number(site)),
      c.db.prepare('SELECT v.id,v.papel,v.desde,v.ate,i.nome instituicao FROM vinculos v JOIN instituicoes i ON i.id=v.instituicao_id WHERE v.user_id=?1 AND ' + inside(a, 'v.instituicao_id') + ' ORDER BY v.desde').bind(id)
    ]);
    if (!u.results[0]) fail(404, 'not_found');
    return { ...u.results[0], turmas: classes.results, ultima_mudanca: last.results[0] || null, vinculos: ties.results };
  },
  /* invitations: the account is born when the person accepts */
  async invite(c, a, b) {
    const email = cleanEmail(b.email);
    if (!['student', 'teacher'].includes(b.role)) fail(400, 'invalid_field');
    const where = a.role === 'admin' ? null : await home(c.db, a, 'admin', b.instituicao) || fail(403, 'denied');
    // An institution does not learn who has an account here, or who else invited the person: whoever opens the link hears it.
    if (!where && await c.db.prepare('SELECT 1 x FROM "user" WHERE email=?1').bind(email).first()) fail(409, 'account_exists');
    if (await c.db.prepare('SELECT 1 x FROM convites WHERE email=?1 AND instituicao_id IS ?3 AND aceito_em IS NULL AND cancelado_em IS NULL AND vence_em>?2').bind(email, iso(), where).first()) fail(409, 'conflict');
    const id = crypto.randomUUID();
    await c.db.batch([
      c.db.prepare('INSERT INTO convites(id,email,papel,criado_por,criado_em,vence_em,instituicao_id) VALUES(?1,?2,?3,?4,?5,?5,?6)').bind(id, email, b.role, a.id, iso(), where),
      log(c.db, a.id, 'ACCOUNT_INVITE', null, { convite: id, role: b.role })
    ]);
    return { id, ...await sendInvite(c, id, email) };
  },
  async invites(c, a) {
    return (await c.db.prepare('SELECT id,email,papel,criado_em,vence_em,aceito_em,cancelado_em,autorizado_em FROM convites WHERE ' + inside(a, 'instituicao_id') + ' ORDER BY criado_em DESC LIMIT 200').all()).results;
  },
  async 'invite-resend'(c, a, b) {
    const i = await c.db.prepare('SELECT id,email FROM convites WHERE id=?1 AND aceito_em IS NULL AND cancelado_em IS NULL AND ' + inside(a, 'instituicao_id')).bind(theId(b.id)).first();
    if (!i) fail(404, 'not_found');
    await limit(c.db, 'invite-mail:' + i.id, 5); // the mailbox belongs to somebody else
    await log(c.db, a.id, 'INVITE_RESEND', null, { convite: i.id }).run();
    return { id: i.id, ...await sendInvite(c, i.id, i.email) };
  },
  async 'invite-cancel'(c, a, b) {
    const [r] = await c.db.batch([
      c.db.prepare('UPDATE convites SET cancelado_em=?2 WHERE id=?1 AND aceito_em IS NULL AND cancelado_em IS NULL AND ' + inside(a, 'instituicao_id')).bind(theId(b.id), iso()),
      logDone(c.db, a.id, 'INVITE_CANCEL', null, { convite: b.id }),
      c.db.prepare('DELETE FROM verification WHERE identifier=?1 AND changes()=1').bind('invite:' + b.id)
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  // Who checked and when. The signed paper stays at the school; what counts as proof is still open (legal review).
  async 'invite-guardian'(c, a, b) {
    const day = typeof b.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(b.day) && !Number.isNaN(Date.parse(b.day)) && b.day <= iso(Date.now() + 86400000).slice(0, 10) ? b.day : fail(400, 'invalid_field');
    const [r] = await c.db.batch([
      c.db.prepare("UPDATE convites SET autorizado_por=?2,autorizado_em=?3 WHERE id=?1 AND papel='student' AND aceito_em IS NULL AND cancelado_em IS NULL AND " + inside(a, 'instituicao_id')).bind(theId(b.id), said(b.who, 120), day),
      logDone(c.db, a.id, 'INVITE_GUARDIAN', null, { convite: b.id })
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  /* one account */
  // Without a mail service the administrator hands the link over in person. Never for another admin.
  async link(c, a, b) {
    const u = await c.db.prepare("SELECT u.id,u.email FROM \"user\" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?1 AND p.role<>'admin' AND p.suspended_at IS NULL").bind(theId(b.id)).first();
    if (!u) return { state: 'unavailable' };
    await limit(c.db, 'reset-mail:' + u.id, 5);
    await log(c.db, a.id, 'PASSWORD_LINK', u.id, {}).run();
    const link = c.url.origin + '/reset-password#token=' + await putToken(c.db, 'reset:' + u.id, '', 3600000);
    return await deliver(c, u.email, 'recover', link) ? { state: 'mailed' } : { state: 'link', link };
  },
  async suspend(c, a, b) {
    if (typeof b.on !== 'boolean') fail(400, 'invalid_field');
    const [r] = await c.db.batch([
      c.db.prepare("UPDATE perfis SET suspended_at=?2 WHERE user_id=?1 AND role<>'admin'").bind(theId(b.id), b.on ? iso() : null),
      logDone(c.db, a.id, b.on ? 'ACCOUNT_SUSPEND' : 'ACCOUNT_RESTORE', b.id, b.on ? { motivo: said(b.reason, 500) } : {}),
      c.db.prepare('DELETE FROM session WHERE userId=?1 AND changes()=1').bind(b.id)
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  async 'factor-reset'(c, a, b) {
    if (b.checked !== true) fail(400, 'invalid_field');
    const u = await c.db.prepare("SELECT u.id,u.email FROM \"user\" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?1 AND u.id<>?2 AND p.role<>'student'").bind(theId(b.id), a.id).first();
    if (!u) return { state: 'unavailable' };
    await c.db.batch([
      c.db.prepare('DELETE FROM auth_totp WHERE userId=?1').bind(u.id),
      c.db.prepare('DELETE FROM session WHERE userId=?1').bind(u.id),
      log(c.db, a.id, 'FACTOR_RESET', u.id, {})
    ]);
    sendMail(c, u.email, 'factor');
    return { state: 'saved' };
  },
  async role(c, a, b) { return { state: await changeRole(c.db, a, theId(b.id), b.from, b.to) }; },
  async email(c, a, b) {
    if (b.checked !== true) fail(400, 'invalid_field');
    const email = cleanEmail(b.email), u = await c.db.prepare("SELECT u.id FROM \"user\" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?1 AND p.role<>'admin'").bind(theId(b.id)).first();
    if (!u || await c.db.prepare('SELECT 1 x FROM "user" WHERE email=?1').bind(email).first()) return { state: 'unavailable' };
    if (!mailer(c.env)) fail(503, 'email_unavailable');
    if (!await askEmail(c, u.id, email)) fail(503, 'email_unavailable');
    await log(c.db, a.id, 'EMAIL_CHANGE_ASKED', u.id, {}).run();
    return { state: 'mailed' };
  },
  // Only a teacher without classes: the pupils' work belongs to the class and stays.
  async 'close-account'(c, a, b) {
    const u = await c.db.prepare("SELECT u.id,u.email FROM \"user\" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?1 AND p.role='teacher'").bind(theId(b.id)).first();
    if (!u) return { state: 'unavailable' };
    if (await c.db.prepare('SELECT 1 x FROM turmas WHERE professor_id=?1').bind(u.id).first()) return { state: 'blocked' };
    await c.env.STORAGE?.put('erased/' + u.id, iso()); // a restored copy must not bring this person back
    await c.db.batch([log(c.db, a.id, 'ACCOUNT_CLOSE', null, { role: 'teacher' }), ...ERASE.map(q => c.db.prepare('DELETE FROM ' + q).bind(u.id))]);
    sendMail(c, u.email, 'erased');
    return { state: 'erased' };
  },
  // The person keeps the account and everything of their own. The database takes the seats in classes away in the same statement.
  async 'vinculo-encerrar'(c, a, b) {
    const allowed = "id=?1 AND ate IS NULL AND " + (a.role === 'admin' ? '1' : "papel<>'admin' AND " + inside(a, 'instituicao_id'));
    const busy = "(papel='teacher' AND EXISTS(SELECT 1 FROM turmas t WHERE t.professor_id=vinculos.user_id AND t.instituicao_id=vinculos.instituicao_id))";
    const v = await c.db.prepare(`SELECT user_id,instituicao_id,papel,${busy} ocupado FROM vinculos WHERE ${allowed}`).bind(theId(b.id)).first();
    if (!v) return { state: 'unavailable' };
    if (v.ocupado) return { state: 'blocked' }; // the classes change hands first
    const [r] = await c.db.batch([
      c.db.prepare(`UPDATE vinculos SET ate=max(desde,?2) WHERE ${allowed} AND NOT ${busy}`).bind(b.id, iso()),
      logDone(c.db, a.id, 'TIE_END', v.user_id, { instituicao: v.instituicao_id, papel: v.papel })
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  /* classes */
  async teachers(c, a) {
    return (await c.db.prepare('SELECT u.id,u.name FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE ' + STAFF + ' AND ' + tiedTo(a, 'u.id', 'teacher') + ' ORDER BY u.name LIMIT 500').all()).results;
  },
  async class(c, a, b) {
    const t = await c.db.prepare('SELECT t.id,t.nome,t.nivel,t.aberta,t.arquivada_em,t.professor_id,u.name professor,(SELECT count(*) FROM turma_membros m WHERE m.turma_id=t.id) alunos,(SELECT count(*) FROM entregas_turma e WHERE e.turma_id=t.id AND e.status IN(\'enviada\',\'em_correcao_ia\',\'corrigida_ia\')) corrigir,l.expires_at FROM turmas t JOIN "user" u ON u.id=t.professor_id LEFT JOIN ai_class_allowlist l ON l.class_id=t.id WHERE t.id=?1 AND ' + inside(a, 't.instituicao_id')).bind(theId(b.id)).first();
    return t ? { ...t, aberta: !!t.aberta, ia: !!t.expires_at && t.expires_at > iso() } : fail(404, 'not_found');
  },
  async 'class-archive'(c, a, b) {
    const at = iso(), mine = ' AND EXISTS(SELECT 1 FROM turmas WHERE id=?1 AND arquivada_em=?2)';
    const [r] = await c.db.batch([
      c.db.prepare('UPDATE turmas SET arquivada_em=?2,aberta=0 WHERE id=?1 AND arquivada_em IS NULL AND ' + inside(a, 'instituicao_id')).bind(theId(b.id), at),
      logDone(c.db, a.id, 'CLASS_ARCHIVE', null, { turma_id: b.id }),
      c.db.prepare('DELETE FROM ai_class_allowlist WHERE class_id=?1' + mine).bind(b.id, at),
      c.db.prepare('DELETE FROM turma_pedidos WHERE turma_id=?1' + mine).bind(b.id, at)
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  async 'class-reopen'(c, a, b) {
    const [r] = await c.db.batch([
      c.db.prepare('UPDATE turmas SET arquivada_em=NULL,professor_id=?2 WHERE id=?1 AND arquivada_em IS NOT NULL AND ' + inside(a, 'instituicao_id') + ' AND ' + mayTeach + ' AND EXISTS(SELECT 1 FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?2 AND ' + STAFF + ')').bind(theId(b.id), theId(b.to)),
      logDone(c.db, a.id, 'CLASS_REOPEN', b.to, { turma_id: b.id })
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  // Lets a teacher leave: pupils' work and unfinished feedback stay, under the new teacher. School AI must be approved again.
  async 'class-transfer'(c, a, b) {
    const to = await c.db.prepare('SELECT u.id FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?1 AND ' + STAFF).bind(theId(b.to)).first();
    if (!to) return { state: 'unavailable' };
    const [r] = await c.db.batch([
      c.db.prepare('UPDATE turmas SET professor_id=?2 WHERE id=?1 AND professor_id<>?2 AND ' + inside(a, 'instituicao_id') + ' AND ' + mayTeach).bind(theId(b.id), to.id),
      logDone(c.db, a.id, 'CLASS_TRANSFER', to.id, { turma_id: b.id }),
      c.db.prepare('DELETE FROM ai_class_allowlist WHERE class_id=?1 AND changes()=1').bind(b.id)
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  async log(c, a, b) {
    const only = { senhas: ["PASSWORD_LINK", "PASSWORD_RESET", "FACTOR_RESET", "TOTP_LOCKED"], papeis: ["ROLE_CHANGE", "ACCOUNT_SETUP", "ACCOUNT_INVITE", "INVITE_RESEND", "INVITE_CANCEL", "INVITE_GUARDIAN", "ACCOUNT_SUSPEND", "ACCOUNT_RESTORE", "ACCOUNT_CLOSE", "ACCOUNT_ERASE", "EMAIL_CHANGE_ASKED", "EMAIL_CHANGED", "TIE_ACCEPT", "TIE_END"], turmas: ["CLASS_ACCEPT", "CLASS_REFUSE", "CLASS_UNDO", "CLASS_LEAVE", "CLASS_REMOVE_MEMBER", "CLASS_OPEN", "CLASS_CLOSE", "CLASS_ROTATE", "CLASS_TRANSFER", "CLASS_ARCHIVE", "CLASS_REOPEN", "CLASS_AI_ON", "CLASS_AI_OFF"] }[b.filter];
    const { results } = await c.db.prepare('SELECT l.created_at,l.action,l.metadata,x.name actor,y.name target FROM audit_logs l LEFT JOIN "user" x ON x.id=l.actor_id LEFT JOIN "user" y ON y.id=l.target_user_id' + (only ? ' WHERE l.action IN (SELECT value FROM json_each(?1))' : ' WHERE ?1 IS NULL') + (a.role === 'admin' ? '' : ` AND (${inside(a, "json_extract(l.metadata,'$.instituicao')")} OR json_extract(l.metadata,'$.turma_id') IN(SELECT id FROM turmas WHERE ${inside(a, 'instituicao_id')}) OR json_extract(l.metadata,'$.convite') IN(SELECT id FROM convites WHERE ${inside(a, 'instituicao_id')}))`) + ' ORDER BY l.created_at DESC,l.rowid DESC LIMIT 200').bind(only ? JSON.stringify(only) : null).all();
    return results;
  },
  // Shows that a warning arrives, by the way the nightly ones take. Once in ten minutes, whoever asks.
  // Only where the environment says so: the real site has no such button. `ver` asks whether it is there.
  async 'alert-test'(c, a, b) {
    if (c.env.ALERT_TEST !== 'yes') return { state: 'none' };
    if (b.ver) return { state: 'ready' };
    const r = await c.db.prepare("INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,'ALERT_TEST',NULL,'{}',?3 WHERE NOT EXISTS(SELECT 1 FROM audit_logs WHERE action='ALERT_TEST' AND created_at>?4)")
      .bind(crypto.randomUUID(), a.id, iso(), iso(Date.now() - 600000)).run();
    return { state: r.meta.changes ? await tellOwner(c.env, 'Sprachio: teste de aviso', ['Isto é um teste. Nada está errado.', 'Alguém da administração pediu em ' + iso().slice(0, 16).replace('T', ', ') + ' UTC. O pedido está no Registro.']) : 'wait' };
  },
  async requests(c) {
    const { results } = await c.db.prepare("SELECT r.request_id,r.kind,r.state,r.created_at,r.closed_at,u.name,u.email,p.role,(SELECT count(*) FROM entregas_turma e WHERE e.aluno_id=u.id AND e.status IN('enviada','em_correcao_ia','corrigida_ia')) corrigir FROM privacy_requests r JOIN \"user\" u ON u.id=r.user_id JOIN perfis p ON p.user_id=u.id ORDER BY r.state<>'pending',r.created_at LIMIT 200").all();
    return results;
  },
  async 'close-request'(c, a, b) {
    if (!UUID.test(b.id || '') || !['complete', 'deny'].includes(b.action)) fail(400, 'invalid_field');
    const r = await c.db.prepare("SELECT r.user_id,r.kind,p.role,u.email FROM privacy_requests r JOIN perfis p ON p.user_id=r.user_id JOIN \"user\" u ON u.id=r.user_id WHERE r.request_id=?1 AND r.state='pending'").bind(b.id).first();
    if (!r) return { state: 'unavailable' };
    const erase = b.action === 'complete' && r.kind === 'delete', motivo = b.action === 'deny' ? said(b.reason, 1000) : null;
    // Staff accounts carry classes and student work; they are demoted and emptied first, on purpose.
    if (erase && r.role !== 'student') return { state: 'blocked' };
    const at = iso();
    // Every later statement checks that this call closed the request, so a denial by someone else wins completely.
    const won = "EXISTS(SELECT 1 FROM privacy_requests WHERE request_id=?2 AND state='completed' AND closed_by=?3 AND closed_at=?4)";
    // Only the identifier: a restored copy must not bring this person back. Written first, so an erasure is never without it.
    if (erase) await c.env.STORAGE?.put('erased/' + r.user_id, at);
    const done = await c.db.batch([
      c.db.prepare("UPDATE privacy_requests SET state=?2,closed_by=?3,closed_at=?4,motivo=?5 WHERE request_id=?1 AND state='pending'").bind(b.id, b.action === 'complete' ? 'completed' : 'denied', a.id, at, motivo),
      c.db.prepare('INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,?3,?4,?5,?6 WHERE changes()=1').bind(crypto.randomUUID(), a.id, erase ? 'ACCOUNT_ERASE' : 'DATA_REQUEST_CLOSE', erase ? null : r.user_id, JSON.stringify({ request: b.id, kind: r.kind, action: b.action }), at),
      ...(erase ? ERASE.map(q => c.db.prepare('DELETE FROM ' + q + ' AND ' + won).bind(r.user_id, b.id, a.id, at)) : [])
    ]);
    if (erase && done[0].meta.changes === 1) sendMail(c, r.email, 'erased');
    else if (erase) await c.env.STORAGE?.delete('erased/' + r.user_id); // someone else answered first
    if (motivo && done[0].meta.changes === 1) await c.db.prepare("INSERT INTO avisos(id,user_id,tipo,titulo,texto,rota,criado_em) VALUES(?1,?2,'conta','A escola respondeu seu pedido',?3,'#/conta/dados',?4)").bind(crypto.randomUUID(), r.user_id, motivo, at).run();
    return { state: done[0].meta.changes === 1 ? (erase ? 'erased' : 'closed') : 'unavailable' };
  },
  async classes(c, a) {
    const { results } = await c.db.prepare('SELECT t.id,t.nome,t.aberta,t.arquivada_em,u.name professor,(SELECT count(*) FROM turma_membros m WHERE m.turma_id=t.id) alunos,l.expires_at FROM turmas t JOIN "user" u ON u.id=t.professor_id LEFT JOIN ai_class_allowlist l ON l.class_id=t.id WHERE ' + inside(a, 't.instituicao_id') + ' ORDER BY t.created_at DESC LIMIT 200').all();
    return results.map(r => ({ ...r, active: !!r.expires_at && r.expires_at > iso() }));
  },
  // Counts only. Old rows are reported, never deleted here: the retention period is the owner's decision.
  async report(c) {
    const ago = days => iso(Date.now() - days * 86400000), day = ago(90).slice(0, 10);
    const [usage, old] = await c.db.batch([
      c.db.prepare("SELECT day,operation,count(*) calls,sum(outcome='success') ok,sum(outcome='failure') failed,sum(dispatch_at IS NOT NULL AND outcome IS NULL) unknown,round(sum(neurons),1) neurons FROM ai_reservations WHERE day>=?1 GROUP BY day,operation ORDER BY day DESC,operation").bind(ago(30).slice(0, 10)),
      c.db.prepare("SELECT (SELECT count(*) FROM ai_reservations WHERE day<?1) usage_90_days,(SELECT count(*) FROM ai_school_attempts WHERE closed_at<?2) attempts_90_days,(SELECT count(*) FROM ai_school_review_versions WHERE created_at<?3) reviews_365_days,(SELECT count(*) FROM privacy_requests WHERE state='pending') pending_requests").bind(day, ago(90), ago(365))
    ]);
    return { usage: usage.results, retention: old.results[0] };
  },
  async 'class-ai'(c, a, b) {
    if (!UUID.test(b.id || '') || typeof b.enabled !== 'boolean') fail(400, 'invalid_field');
    const [r] = await c.db.batch([
      b.enabled ? c.db.prepare('INSERT INTO ai_class_allowlist(class_id,reviewed_by,expires_at) SELECT id,?2,?3 FROM turmas WHERE id=?1 AND arquivada_em IS NULL ON CONFLICT(class_id) DO UPDATE SET reviewed_by=excluded.reviewed_by,expires_at=excluded.expires_at').bind(b.id, a.id, iso(Date.now() + 180 * 86400000))
        : c.db.prepare('DELETE FROM ai_class_allowlist WHERE class_id=?1').bind(b.id),
      logDone(c.db, a.id, b.enabled ? 'CLASS_AI_ON' : 'CLASS_AI_OFF', null, { turma_id: b.id })
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  }
};
export const ADMIN = Object.keys(operations);
export async function adminRoute(c, actor, name, body) {
  if (actor.role !== 'admin' && !(actor.staff && INSTITUTION.has(name) && await runsOne(c.db, actor))) fail(403, 'denied');
  if (actor.aal < 2) fail(403, 'mfa_required');
  if (c.request.method !== 'POST' || !Object.hasOwn(operations, name)) fail(404, 'not_found');
  if (CONFIRM.has(name)) await confirmCode(c, actor, body?.code);
  return operations[name](c, actor, body || {});
}
