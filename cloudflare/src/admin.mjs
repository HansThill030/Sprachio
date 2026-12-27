// Personal data export, and the admin operations that used to need direct database access.
import { fail, iso, putToken, sendMail } from './auth.mjs';
import { UUID } from './data.mjs';

const OWN = { perfis: 'user_id', turma_membros: 'user_id', entregas_turma: 'aluno_id', historico: 'user_id', erros_aprendizagem: 'user_id', vocabulario: 'user_id', rascunhos: 'user_id', privacy_preferences: 'user_id', privacy_events: 'user_id', privacy_requests: 'user_id', ai_reservations: 'user_id' };

export async function exportData(c, actor) {
  if (actor.staff && actor.aal < 2) fail(403, 'mfa_required');
  const names = Object.keys(OWN);
  const rows = await c.db.batch([
    c.db.prepare('SELECT id,name,email,emailVerified,createdAt FROM "user" WHERE id=?1').bind(actor.id),
    ...names.map(t => c.db.prepare('SELECT * FROM ' + t + ' WHERE ' + OWN[t] + '=?1').bind(actor.id)),
    c.db.prepare('SELECT id,nome,created_at FROM turmas WHERE professor_id=?1').bind(actor.id)
  ]);
  // closed_by names a member of staff, not the person asking.
  return { gerado_em: iso(), conta: rows[0].results[0], ...Object.fromEntries(names.map((t, i) => [t, rows[i + 1].results.map(({ closed_by, ...r }) => r)])), turmas_criadas: rows.at(-1).results };
}

const log = (db, actor, action, target, metadata) => db.prepare('INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) VALUES(?1,?2,?3,?4,?5,?6)')
  .bind(crypto.randomUUID(), actor, action, target, JSON.stringify(metadata), iso());

const operations = {
  async users(c, a, b) {
    const text = typeof b.query === 'string' ? b.query.trim().toLowerCase().slice(0, 100) : '';
    const { results } = await c.db.prepare('SELECT u.id,u.name,u.email,p.role,p.suspended_at IS NOT NULL suspended FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE instr(lower(u.name)||char(10)||u.email,?1)>0 OR ?1=\'\' ORDER BY u.createdAt DESC LIMIT 50').bind(text).all();
    return results;
  },
  async invite(c, a, b) {
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '', name = typeof b.name === 'string' ? b.name.trim() : '';
    if (email.length > 254 || !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email) || !name || name.length > 80 || !['student', 'teacher'].includes(b.role)) fail(400, 'invalid_field');
    if (await c.db.prepare('SELECT 1 x FROM "user" WHERE email=?1').bind(email).first()) fail(409, 'conflict');
    const id = crypto.randomUUID(), now = iso();
    // Verified because only the invited mailbox receives the link, or the admin hands it over in person.
    await c.db.batch([
      c.db.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)').bind(id, name, email, now),
      c.db.prepare("INSERT INTO account(id,accountId,providerId,userId,createdAt,updatedAt) VALUES(?1,?2,'credential',?2,?3,?3)").bind(crypto.randomUUID(), id, now),
      c.db.prepare('INSERT INTO perfis(user_id,nome,role,updated_at) VALUES(?1,?2,?3,?4)').bind(id, name, b.role, now),
      log(c.db, a.id, 'ACCOUNT_INVITE', id, { role: b.role })
    ]);
    const link = c.url.origin + '/reset-password#token=' + await putToken(c.db, 'reset:' + id, '', 72 * 3600000);
    const mailed = sendMail(c, email, 'Sprachio: convite', 'Você recebeu um convite para o Sprachio. Crie sua senha em até 72 horas: ' + link);
    return mailed ? { state: 'mailed' } : { state: 'link', link };
  },
  // For an expired invite, or someone without a working mailbox. Never for another admin.
  async link(c, a, b) {
    const u = UUID.test(b.id || '') && await c.db.prepare("SELECT u.id,u.email FROM \"user\" u JOIN perfis p ON p.user_id=u.id WHERE u.id=?1 AND p.role<>'admin' AND p.suspended_at IS NULL").bind(b.id).first();
    if (!u) return { state: 'unavailable' };
    await log(c.db, a.id, 'PASSWORD_LINK', u.id, {}).run();
    const link = c.url.origin + '/reset-password#token=' + await putToken(c.db, 'reset:' + u.id, '', 72 * 3600000);
    return sendMail(c, u.email, 'Sprachio: crie sua senha', 'Um administrador enviou este link para você criar uma nova senha em até 72 horas: ' + link) ? { state: 'mailed' } : { state: 'link', link };
  },
  async suspend(c, a, b) {
    if (!UUID.test(b.id || '') || typeof b.on !== 'boolean') fail(400, 'invalid_field');
    const [r] = await c.db.batch([
      c.db.prepare("UPDATE perfis SET suspended_at=?2 WHERE user_id=?1 AND role<>'admin'").bind(b.id, b.on ? iso() : null),
      c.db.prepare('DELETE FROM session WHERE userId=?1 AND changes()=1').bind(b.id),
      log(c.db, a.id, b.on ? 'ACCOUNT_SUSPEND' : 'ACCOUNT_RESTORE', b.id, {})
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  // Lets a teacher leave: pupils' work stays, under the new teacher. School AI must be approved again.
  async 'class-transfer'(c, a, b) {
    const to = typeof b.email === 'string' && await c.db.prepare("SELECT u.id FROM \"user\" u JOIN perfis p ON p.user_id=u.id WHERE u.email=?1 AND p.role IN('teacher','admin') AND p.suspended_at IS NULL").bind(b.email.trim().toLowerCase()).first();
    if (!UUID.test(b.id || '') || !to) return { state: 'unavailable' };
    const [r] = await c.db.batch([
      c.db.prepare('UPDATE turmas SET professor_id=?2 WHERE id=?1 AND professor_id<>?2').bind(b.id, to.id),
      c.db.prepare('DELETE FROM ai_class_allowlist WHERE class_id=?1').bind(b.id),
      log(c.db, a.id, 'CLASS_TRANSFER', to.id, { turma_id: b.id })
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  },
  async requests(c) {
    const { results } = await c.db.prepare("SELECT r.request_id,r.kind,r.created_at,u.name,u.email,p.role FROM privacy_requests r JOIN \"user\" u ON u.id=r.user_id JOIN perfis p ON p.user_id=u.id WHERE r.state='pending' ORDER BY r.created_at LIMIT 100").all();
    return results;
  },
  async 'close-request'(c, a, b) {
    if (!UUID.test(b.id || '') || !['complete', 'deny'].includes(b.action)) fail(400, 'invalid_field');
    const r = await c.db.prepare("SELECT r.user_id,r.kind,p.role FROM privacy_requests r JOIN perfis p ON p.user_id=r.user_id WHERE r.request_id=?1 AND r.state='pending'").bind(b.id).first();
    if (!r) return { state: 'unavailable' };
    const erase = b.action === 'complete' && r.kind === 'delete';
    // Staff accounts carry classes and student work; they are demoted and emptied first, on purpose.
    if (erase && r.role !== 'student') return { state: 'blocked' };
    const at = iso(), works = '(SELECT id FROM entregas_turma WHERE aluno_id=?1)';
    // Every later statement checks that this call closed the request, so a denial by someone else wins completely.
    const won = "EXISTS(SELECT 1 FROM privacy_requests WHERE request_id=?2 AND state='completed' AND closed_by=?3 AND closed_at=?4)";
    const done = await c.db.batch([
      c.db.prepare("UPDATE privacy_requests SET state=?2,closed_by=?3,closed_at=?4 WHERE request_id=?1 AND state='pending'").bind(b.id, b.action === 'complete' ? 'completed' : 'denied', a.id, at),
      c.db.prepare('INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,?3,?4,?5,?6 WHERE changes()=1').bind(crypto.randomUUID(), a.id, erase ? 'ACCOUNT_ERASE' : 'DATA_REQUEST_CLOSE', erase ? null : r.user_id, JSON.stringify({ request: b.id, kind: r.kind, action: b.action }), at),
      ...(erase ? [
        'ai_school_attempts WHERE delivery_id IN ' + works, 'ai_school_review_versions WHERE delivery_id IN ' + works,
        ...['access_join_attempts', 'ai_reservations', 'ai_user_day', 'privacy_events', 'privacy_preferences', 'turma_membros', 'turma_pedidos', 'historico', 'vocabulario', 'rascunhos', 'uso_diario', 'professores'].map(t => t + ' WHERE user_id=?1'),
        '"user" WHERE id=?1', // the rest cascades
        'privacy_requests WHERE user_id=?1' // last: the condition reads it
      ].map(q => c.db.prepare('DELETE FROM ' + q + ' AND ' + won).bind(r.user_id, b.id, a.id, at)) : [])
    ]);
    return { state: done[0].meta.changes === 1 ? (erase ? 'erased' : 'closed') : 'unavailable' };
  },
  async classes(c) {
    const { results } = await c.db.prepare('SELECT t.id,t.nome,u.name professor,l.expires_at FROM turmas t JOIN "user" u ON u.id=t.professor_id LEFT JOIN ai_class_allowlist l ON l.class_id=t.id ORDER BY t.created_at DESC LIMIT 200').all();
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
      b.enabled ? c.db.prepare('INSERT INTO ai_class_allowlist(class_id,reviewed_by,expires_at) SELECT id,?2,?3 FROM turmas WHERE id=?1 ON CONFLICT(class_id) DO UPDATE SET reviewed_by=excluded.reviewed_by,expires_at=excluded.expires_at').bind(b.id, a.id, iso(Date.now() + 180 * 86400000))
        : c.db.prepare('DELETE FROM ai_class_allowlist WHERE class_id=?1').bind(b.id),
      log(c.db, a.id, b.enabled ? 'CLASS_AI_ON' : 'CLASS_AI_OFF', null, { turma_id: b.id })
    ]);
    return { state: r.meta.changes ? 'saved' : 'unavailable' };
  }
};
export async function adminRoute(c, actor, name, body) {
  if (actor.role !== 'admin') fail(403, 'denied');
  if (actor.aal < 2) fail(403, 'mfa_required');
  if (c.request.method !== 'POST' || !Object.hasOwn(operations, name)) fail(404, 'not_found');
  return operations[name](c, actor, body || {});
}
