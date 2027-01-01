// Ports of the PostgreSQL functions in supabase/staging. PostgreSQL row locks become guarded statements
// inside one db.batch() (a transaction): each later statement runs only if changes()=1 for the one before.
import { validRubric } from '../../supabase/functions/gemini-proxy-v2/rubric.mjs';
import { fail } from './auth.mjs';
import { iso } from './day.mjs';
import { UUID } from './data.mjs';

export const POLICY = 'staging-v1';
const LEASE_MS = 3 * 60000;
const today = () => iso().slice(0, 10);
const unavailable = { state: 'unavailable' };
const audit = (db, actor, action, target, metadata) =>
  db.prepare('INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,?3,?4,?5,?6 WHERE changes()=1')
    .bind(crypto.randomUUID(), actor, action, target, JSON.stringify(metadata), iso());

/* ---------- Institutions ---------- */
// The one rule of who reaches what. An administrator of the site reaches every institution; one of an institution only its own,
// and that is asked inside each statement, of the living tie, never of the browser. actor.id comes from the session.
const literal = id => UUID.test(id) ? `'${id}'` : fail(403, 'denied');
const runs = actor => `(SELECT instituicao_id FROM vinculos WHERE user_id=${literal(actor.id)} AND papel='admin' AND ate IS NULL)`;
export const inside = (actor, column) => actor.role === 'admin' ? '1' : `${column} IN ${runs(actor)}`;
export const tiedTo = (actor, user, role) => actor.role === 'admin' ? '1' : `EXISTS(SELECT 1 FROM vinculos v WHERE v.user_id=${user} AND v.ate IS NULL${role ? ` AND v.papel='${role}'` : ''} AND v.instituicao_id IN ${runs(actor)})`;
export const runsOne = async (db, actor) => !!await db.prepare('SELECT 1 x WHERE EXISTS' + runs(actor)).first();
// For what is made new: the institution of the person in this role. The browser may only choose between several of their own.
export async function home(db, actor, role, chosen) {
  const own = (await db.prepare('SELECT instituicao_id id FROM vinculos WHERE user_id=?1 AND papel=?2 AND ate IS NULL').bind(actor.id, role).all()).results.map(r => r.id);
  if (chosen !== undefined) return own.includes(chosen) ? chosen : fail(403, 'denied');
  return own.length > 1 ? fail(400, 'institution_required') : own[0] ?? null;
}
// In an UPDATE of turmas: ?2 may teach this class. The database refuses the rest anyway; this makes an answer of it.
export const mayTeach = `(professor_id=?2 OR CASE WHEN instituicao_id IS NULL THEN NOT EXISTS(SELECT 1 FROM vinculos v WHERE v.user_id=?2 AND v.papel='teacher' AND v.ate IS NULL)
  ELSE EXISTS(SELECT 1 FROM vinculos v WHERE v.user_id=?2 AND v.papel='teacher' AND v.ate IS NULL AND v.instituicao_id=turmas.instituicao_id) END)`;

/* ---------- Classes and roles ---------- */
export async function joinClass(db, actor, code) {
  if (actor.role !== 'student') return 'denied';
  if (typeof code !== 'string' || !/^[A-Z0-9]{6}$/.test(code)) return 'unavailable';
  const hit = await db.prepare('INSERT INTO access_join_attempts(user_id,day,attempts) VALUES(?1,?2,1) ON CONFLICT(user_id,day) DO UPDATE SET attempts=attempts+1 WHERE attempts<20 RETURNING attempts').bind(actor.id, today()).first();
  if (!hit) return 'limit';
  const klass = await db.prepare('SELECT id FROM turmas WHERE codigo=?1 AND aberta=1').bind(code).first();
  if (!klass) return 'unavailable';
  if (await db.prepare('SELECT 1 x FROM turma_membros WHERE turma_id=?1 AND user_id=?2').bind(klass.id, actor.id).first()) return 'already_member';
  // Someone the teacher removed cannot ask again with the same code.
  if (await db.prepare('SELECT 1 x FROM turma_bloqueios WHERE turma_id=?1 AND user_id=?2').bind(klass.id, actor.id).first()) return 'unavailable';
  await db.prepare('INSERT INTO turma_pedidos(turma_id,user_id,created_at) VALUES(?1,?2,?3) ON CONFLICT DO NOTHING').bind(klass.id, actor.id, iso()).run();
  return 'requested';
}

// Same names and answers as the SQL functions prepared for Supabase.
export async function classRequests(db, actor, klass) {
  if (!UUID.test(klass || '') || !actor.staff || actor.aal < 2) return [];
  const { results } = await db.prepare('SELECT r.user_id,u.name nome,u.email,r.created_at pedido_em FROM turma_pedidos r JOIN "user" u ON u.id=r.user_id JOIN turmas t ON t.id=r.turma_id WHERE r.turma_id=?1 AND t.professor_id=?2 ORDER BY r.created_at LIMIT 200').bind(klass, actor.id).all();
  return results;
}

export async function answerRequest(db, actor, klass, student, accept) {
  if (!UUID.test(klass || '') || !UUID.test(student || '') || typeof accept !== 'boolean' || !actor.staff || actor.aal < 2) return false;
  const [gone] = await db.batch([
    db.prepare('DELETE FROM turma_pedidos WHERE turma_id=?1 AND user_id=?2 AND EXISTS(SELECT 1 FROM turmas WHERE id=?1 AND professor_id=?3)').bind(klass, student, actor.id),
    audit(db, actor.id, accept ? 'CLASS_ACCEPT' : 'CLASS_REFUSE', student, { turma_id: klass }),
    ...(accept ? [db.prepare("INSERT INTO turma_membros(turma_id,user_id,joined_at) SELECT ?1,?2,?3 WHERE changes()=1 AND EXISTS(SELECT 1 FROM perfis WHERE user_id=?2 AND role='student') ON CONFLICT DO NOTHING").bind(klass, student, iso())] : [])
  ]);
  return gone.meta.changes === 1;
}

export async function removeMember(db, actor, klass, member) {
  if (!UUID.test(klass || '') || !UUID.test(member || '')) return 'denied';
  const self = member === actor.id;
  if (!self) {
    if (!actor.staff || actor.aal < 2) return 'denied';
    if (!await db.prepare('SELECT 1 x FROM turmas WHERE id=?1 AND professor_id=?2').bind(klass, actor.id).first()) return 'denied';
  }
  const [gone] = await db.batch([
    db.prepare('DELETE FROM turma_membros WHERE turma_id=?1 AND user_id=?2').bind(klass, member),
    audit(db, actor.id, self ? 'CLASS_LEAVE' : 'CLASS_REMOVE_MEMBER', member, { turma_id: klass }),
    // Someone the teacher removed cannot come back with the same code; leaving on your own blocks nothing.
    ...(self ? [] : [db.prepare('INSERT INTO turma_bloqueios(turma_id,user_id,created_at) SELECT ?1,?2,?3 WHERE changes()=1 ON CONFLICT DO NOTHING').bind(klass, member, iso())])
  ]);
  return gone.meta.changes === 1 ? 'removed' : 'unavailable';
}

// The owner closes or opens the class, or issues a new code. A new code also readmits people removed before.
export async function classAccess(db, actor, klass, action) {
  if (!UUID.test(klass || '') || !['open', 'close', 'rotate'].includes(action) || !actor.staff || actor.aal < 2) return 'denied';
  const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b & 31]).join('');
  const set = { open: 'aberta=1', close: 'aberta=0', rotate: 'codigo=?3' }[action];
  const args = action === 'rotate' ? [klass, actor.id, code] : [klass, actor.id];
  const [done] = await db.batch([
    db.prepare('UPDATE turmas SET ' + set + ' WHERE id=?1 AND professor_id=?2 AND arquivada_em IS NULL RETURNING codigo,aberta').bind(...args),
    audit(db, actor.id, 'CLASS_' + action.toUpperCase(), null, { turma_id: klass }),
    ...(action === 'rotate' ? [db.prepare('DELETE FROM turma_bloqueios WHERE turma_id=?1 AND changes()=1').bind(klass)] : [])
  ]);
  return done.results.length ? { codigo: done.results[0].codigo, aberta: !!done.results[0].aberta } : 'denied';
}

export async function changeRole(db, actor, target, expected, next) {
  const roles = ['student', 'teacher'];
  if (actor.role !== 'admin' || actor.aal < 2 || !UUID.test(target || '') || target === actor.id || !roles.includes(expected) || !roles.includes(next) || expected === next) return 'denied';
  const row = await db.prepare('SELECT role FROM perfis WHERE user_id=?1').bind(target).first();
  if (row?.role !== expected) return 'unavailable';
  const ties = next === 'student' ? "(EXISTS(SELECT 1 FROM turmas WHERE professor_id=?1) OR EXISTS(SELECT 1 FROM vinculos WHERE user_id=?1 AND papel<>'student' AND ate IS NULL))" : 'EXISTS(SELECT 1 FROM turma_membros WHERE user_id=?1)';
  const [changed] = await db.batch([
    db.prepare("UPDATE perfis SET role=?3,updated_at=?4 WHERE user_id=?1 AND role=?2 AND EXISTS(SELECT 1 FROM perfis WHERE user_id=?5 AND role='admin') AND NOT " + ties).bind(target, expected, next, iso(), actor.id),
    audit(db, actor.id, 'ROLE_CHANGE', target, { previous_role: expected, new_role: next }),
    db.prepare('DELETE FROM session WHERE userId=?1 AND changes()=1').bind(target)
  ]);
  return changed.meta.changes === 1 ? 'changed' : 'blocked';
}

/* ---------- AI quota, usage and privacy ---------- */
export async function reserveQuota(db, user, request, operation, tokens) {
  const day = today();
  // One practice request per person at a time: a double click or a second tab costs nothing. School corrections have their own lock per delivery.
  const running = (operation, since) => `SELECT 1 x FROM ai_reservations WHERE user_id=?1 AND ${operation}<>'school_correction' AND operation=${operation} AND completed_at IS NULL AND dispatch_at>${since}`;
  const done = await db.batch([
    db.prepare('INSERT INTO ai_global_day(day,calls,tokens) VALUES(?1,0,0) ON CONFLICT DO NOTHING').bind(day),
    db.prepare('INSERT INTO ai_user_day(user_id,day,calls,tokens) VALUES(?1,?2,0,0) ON CONFLICT DO NOTHING').bind(user, day),
    db.prepare('INSERT INTO ai_reservations(user_id,request_id,day,operation,reserved_tokens,dispatch_at) SELECT ?1,?2,?3,?4,?5,?6 WHERE NOT EXISTS(' + running('?4', '?7') + ') AND EXISTS(SELECT 1 FROM ai_global_day WHERE day=?3 AND calls<400 AND tokens+?5<=1200000) AND EXISTS(SELECT 1 FROM ai_user_day WHERE user_id=?1 AND day=?3 AND calls<40 AND tokens+?5<=120000) ON CONFLICT DO NOTHING').bind(user, request, day, operation, tokens, iso(), iso(Date.now() - 100000)),
    db.prepare('UPDATE ai_global_day SET calls=calls+1,tokens=tokens+?2 WHERE day=?1 AND changes()=1').bind(day, tokens),
    db.prepare('UPDATE ai_user_day SET calls=calls+1,tokens=tokens+?3 WHERE user_id=?1 AND day=?2 AND changes()=1').bind(user, day, tokens)
  ]);
  if (done[2].meta.changes === 1) return 'reserved';
  return await db.prepare('SELECT 1 x FROM ai_reservations WHERE user_id=?1 AND request_id=?2 UNION ' + running('?3', '?4')).bind(user, request, operation, iso(Date.now() - 100000)).first() ? 'duplicate' : 'limit';
}

export async function recordUsage(db, provider, user, request, action, redactions) {
  const r = action === 'dispatch'
    ? await db.prepare("UPDATE ai_reservations SET dispatch_at=?3,provider=?5,redaction_count=?4 WHERE user_id=?1 AND request_id=?2 AND provider IS NULL").bind(user, request, iso(), redactions, provider).run()
    : await db.prepare('UPDATE ai_reservations SET completed_at=?3,outcome=?4 WHERE user_id=?1 AND request_id=?2 AND dispatch_at IS NOT NULL AND completed_at IS NULL').bind(user, request, iso(), action).run();
  return r.meta.changes === 1 ? 'recorded' : 'unconfirmed';
}

export async function privacyGate(db, actor, operation, scope, photos = false) {
  const allows = async (user, field) => !!await db.prepare('SELECT 1 x FROM privacy_preferences WHERE user_id=?1 AND policy_version=?2 AND ' + field + '=1').bind(user, POLICY).first();
  if (operation === 'practice') return scope === null && await allows(actor.id, photos ? 'photos_enabled' : 'practice_enabled') ? 'allowed' : 'denied';
  if (!actor.staff || !await allows(actor.id, 'school_enabled')) return 'denied';
  let klass = scope;
  if (operation === 'school_correction') {
    const d = await db.prepare('SELECT turma_id,aluno_id FROM entregas_turma WHERE id=?1').bind(scope).first();
    if (!d || !await allows(d.aluno_id, 'school_enabled')) return 'denied';
    klass = d.turma_id;
  } else if (operation !== 'assignment_generation') return 'denied';
  return await db.prepare('SELECT 1 x FROM turmas t JOIN ai_class_allowlist l ON l.class_id=t.id WHERE t.id=?1 AND t.professor_id=?2 AND l.expires_at>?3').bind(klass, actor.id, iso()).first() ? 'allowed' : 'denied';
}

export async function privacyPreferences(db, user, request, action, policy, practice, school, photos = false) {
  if (action === 'set') {
    if (policy !== POLICY) return unavailable;
    const p = practice ? 1 : 0, s = school ? 1 : 0, f = photos ? 1 : 0;
    const ev = await db.prepare('SELECT * FROM privacy_events WHERE request_id=?1').bind(request).first();
    if (ev && (ev.user_id !== user || ev.practice_enabled !== p || ev.school_enabled !== s || ev.photos_enabled !== f)) return unavailable;
    if (!ev) await db.batch([
      db.prepare('INSERT INTO privacy_events(request_id,user_id,policy_version,practice_enabled,school_enabled,created_at,photos_enabled) VALUES(?1,?2,?3,?4,?5,?6,?7)').bind(request, user, POLICY, p, s, iso(), f),
      db.prepare('INSERT INTO privacy_preferences(user_id,policy_version,practice_enabled,school_enabled,changed_at,photos_enabled) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(user_id) DO UPDATE SET photos_enabled=excluded.photos_enabled, policy_version=excluded.policy_version,practice_enabled=excluded.practice_enabled,school_enabled=excluded.school_enabled,changed_at=excluded.changed_at').bind(user, POLICY, p, s, iso(), f)
    ]);
  } else if (action !== 'read') {
    await db.prepare('INSERT INTO privacy_requests(request_id,user_id,kind,created_at) VALUES(?1,?2,?3,?4) ON CONFLICT DO NOTHING').bind(request, user, action, iso()).run();
    const ticket = await db.prepare("SELECT request_id FROM privacy_requests WHERE user_id=?1 AND kind=?2 AND state='pending'").bind(user, action).first();
    return ticket ? { state: 'requested', request_id: ticket.request_id } : unavailable;
  }
  const pref = await db.prepare('SELECT practice_enabled,school_enabled,photos_enabled FROM privacy_preferences WHERE user_id=?1 AND policy_version=?2').bind(user, POLICY).first();
  const { results } = await db.prepare('SELECT request_id,kind,state,created_at FROM privacy_requests WHERE user_id=?1 ORDER BY created_at DESC LIMIT 20').bind(user).all();
  return { state: 'ready', policy_version: POLICY, practice_enabled: !!pref?.practice_enabled, school_enabled: !!pref?.school_enabled, photos_enabled: !!pref?.photos_enabled, requests: results };
}

/* ---------- School correction and review ---------- */
// The delivery, its task level and class owner in one read. Returns null unless the actor owns the class.
async function delivery(db, actor, id) {
  if (!actor.staff) return null;
  return db.prepare('SELECT d.id,d.status,d.texto,d.feedback,d.corrigido_em,a.niveau,a.aufgabenstellung FROM entregas_turma d JOIN aufgabas_turma a ON a.id=d.tarefa_id AND a.turma_id=d.turma_id JOIN turmas t ON t.id=d.turma_id WHERE d.id=?1 AND t.professor_id=?2').bind(id, actor.id).first();
}
const untouched = "EXISTS(SELECT 1 FROM entregas_turma WHERE id=?1 AND status='enviada' AND feedback IS NULL AND corrigido_em IS NULL)";
const noVersions = 'NOT EXISTS(SELECT 1 FROM ai_school_review_versions WHERE delivery_id=?1)';
const FEEDBACK_KEYS = ['niveau_einschaetzung', 'status', 'erfuellung', 'aufbau', 'sprache', 'tipp', 'korrekturen'];
const validFeedback = f => !!f && FEEDBACK_KEYS.every(k => Object.hasOwn(f, k)) && Array.isArray(f.korrekturen) && f.korrekturen.length <= 6 &&
  ['erreicht', 'knapp erreicht', 'noch nicht erreicht', 'übertroffen'].includes(f.status) && new TextEncoder().encode(JSON.stringify(f)).length <= 40000;

export async function schoolAttempt(db, actor, id, request, action, feedback = null) {
  const d = await delivery(db, actor, id);
  if (!d) return unavailable;
  const mine = await db.prepare('SELECT * FROM ai_school_attempts WHERE request_id=?1').bind(request).first();
  if (mine && (mine.delivery_id !== id || (mine.actor_id !== actor.id && !['recover', 'inspect'].includes(action)))) return unavailable;
  const active = await db.prepare("SELECT request_id,lease_until FROM ai_school_attempts WHERE delivery_id=?1 AND state='active'").bind(id).first();
  const first = await db.prepare('SELECT origin FROM ai_school_review_versions WHERE delivery_id=?1 AND version=0').bind(id).first();
  const corrected = ['corrigida_ia', 'corrigida_professora'].includes(d.status);
  const running = a => ({ state: a.lease_until <= iso() ? 'recovery_required' : 'in_progress', request_id: a.request_id });
  if (d.status === 'enviada' && first?.origin === 'manual' && ['inspect', 'claim'].includes(action)) return { state: 'manual_review' };

  if (action === 'inspect') {
    if (corrected && first) return { state: 'completed' };
    if (active && d.status === 'em_correcao_ia') return running(active);
    return d.status === 'enviada' && !active ? { state: 'ready' } : unavailable;
  }
  if (action === 'claim') {
    if (mine && mine.state !== 'active') return mine.state === 'completed' ? (corrected ? { state: 'completed' } : unavailable) : { state: 'failed' };
    if (active) return d.status === 'em_correcao_ia' ? running(active) : unavailable;
    const [claimed] = await db.batch([
      db.prepare("INSERT INTO ai_school_attempts(request_id,actor_id,delivery_id,state,lease_until,created_at) SELECT ?2,?3,?1,'active',?4,?5 WHERE " + untouched + ' AND ' + noVersions + ' ON CONFLICT DO NOTHING').bind(id, request, actor.id, iso(Date.now() + LEASE_MS), iso()),
      db.prepare("UPDATE entregas_turma SET status='em_correcao_ia' WHERE id=?1 AND changes()=1").bind(id)
    ]);
    return claimed.meta.changes === 1 ? { state: 'claimed', texto: d.texto, niveau: d.niveau, aufgabenstellung: d.aufgabenstellung } : unavailable;
  }
  if (!mine) return unavailable;
  if (action === 'finish' && mine.state === 'completed' && corrected) return { state: 'completed' };
  if (mine.state !== 'active' || d.status !== 'em_correcao_ia') return unavailable;
  const expired = mine.lease_until <= iso();
  if (action === 'recover' && !expired) return { state: 'in_progress' };
  if (action !== 'recover' && expired) return { state: 'recovery_required' };
  if (action === 'recover' || action === 'fail') {
    const [closed] = await db.batch([
      db.prepare("UPDATE ai_school_attempts SET state=?2,closed_at=?3,recovered_by=?4 WHERE request_id=?1 AND state='active'").bind(request, action === 'fail' ? 'failed' : 'expired', iso(), action === 'fail' ? null : actor.id),
      db.prepare("UPDATE entregas_turma SET status='enviada' WHERE id=?1 AND status='em_correcao_ia' AND changes()=1").bind(id)
    ]);
    return closed.meta.changes === 1 ? { state: action === 'fail' ? 'failed' : 'recovered' } : unavailable;
  }
  if (action !== 'finish' || !validFeedback(feedback)) return unavailable;
  const [stored] = await db.batch([
    db.prepare("INSERT INTO ai_school_review_versions(delivery_id,version,request_id,actor_id,state,origin,feedback,created_at) SELECT ?1,0,?2,?3,'ai','ai',?4,?5 WHERE EXISTS(SELECT 1 FROM ai_school_attempts WHERE request_id=?2 AND state='active' AND lease_until>?5) ON CONFLICT DO NOTHING").bind(id, request, actor.id, JSON.stringify(feedback), iso()),
    db.prepare("UPDATE entregas_turma SET status='corrigida_ia' WHERE id=?1 AND changes()=1").bind(id),
    db.prepare("UPDATE ai_school_attempts SET state='completed',closed_at=?2 WHERE request_id=?1 AND changes()=1").bind(request, iso())
  ]);
  return stored.meta.changes === 1 ? { state: 'completed' } : unavailable;
}

const EMPTY = { niveau_einschaetzung: '', status: '', erfuellung: '', aufbau: '', sprache: '', tipp: '', korrekturen: [] };
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const NEXT = { save: 'draft', approve: 'approved', reject: 'rejected', publish: 'published' };
const FROM = { save: ['ai', 'draft', 'rejected', 'approved'], approve: ['draft'], reject: ['ai', 'draft', 'approved'], publish: ['approved'] };

export async function schoolReview(db, actor, id, request, action, version, feedback, reason, published = () => {}) {
  const d = await delivery(db, actor, id);
  if (!d || !['A2', 'B1', 'C1'].includes(d.niveau)) return unavailable;
  const get = (where, ...args) => db.prepare('SELECT * FROM ai_school_review_versions WHERE ' + where).bind(...args).first();
  const v = await get('delivery_id=?1 ORDER BY version DESC LIMIT 1', id);
  const prior = action === 'read' ? null : await get('request_id=?1', request);
  const rubricOk = f => validRubric(f?.rubric) && f.rubric.level === d.niveau;

  if (action === 'start') {
    if (prior) return prior.delivery_id === id && prior.actor_id === actor.id && prior.origin === 'manual' && prior.version === 0 ? { state: 'committed', version: 0 } : unavailable;
    if (v) return { state: 'conflict' };
    const r = await db.prepare("INSERT INTO ai_school_review_versions(delivery_id,version,request_id,actor_id,state,origin,feedback,created_at) SELECT ?1,0,?2,?3,'draft','manual',?4,?5 WHERE " + untouched + " AND NOT EXISTS(SELECT 1 FROM ai_school_attempts WHERE delivery_id=?1 AND state='active') ON CONFLICT DO NOTHING").bind(id, request, actor.id, JSON.stringify(EMPTY), iso()).run();
    return r.meta.changes === 1 ? { state: 'committed', version: 0 } : unavailable;
  }
  if (!v) {
    const active = await db.prepare("SELECT 1 x FROM ai_school_attempts WHERE delivery_id=?1 AND state='active'").bind(id).first();
    return action === 'read' && version === null && d.status === 'enviada' && !active ? { state: 'ready', level: d.niveau } : unavailable;
  }
  const open = (v.origin === 'manual' && d.status === 'enviada') || (v.origin === 'ai' && d.status === 'corrigida_ia');
  if (!open && d.status !== 'corrigida_professora') return unavailable;
  const view = x => ({ state: x.state, version: x.version, feedback: JSON.parse(x.feedback), reason: x.reason, origin: x.origin, level: d.niveau });
  if (action === 'read') {
    if (version !== null) {
      const old = await get('delivery_id=?1 AND version=?2', id, version);
      return old ? view(old) : unavailable;
    }
    const { results } = await db.prepare('SELECT version,state,origin,actor_id,created_at FROM ai_school_review_versions WHERE delivery_id=?1 ORDER BY version DESC LIMIT 30').bind(id).all();
    return { ...view(v), history: results };
  }
  // A retry of the same request reports what was stored and never writes again.
  if (prior) {
    const match = prior.delivery_id === id && prior.actor_id === actor.id && prior.version === version + 1 && prior.state === NEXT[action] &&
      (action !== 'save' || same(JSON.parse(prior.feedback), feedback)) && (action !== 'reject' || prior.reason === reason);
    return match ? { state: 'committed', version: prior.version } : unavailable;
  }
  if (version !== v.version) return { state: 'conflict' };
  if (!open || !FROM[action].includes(v.state)) return unavailable;
  if (v.version >= 1000) return { state: 'limit' };
  const current = JSON.parse(v.feedback);
  if (action === 'save' && !(validFeedback(feedback) && rubricOk(feedback))) return unavailable;
  if (action === 'approve' && (v.version < 1 || !rubricOk(current))) return unavailable;
  if (action === 'publish' && !rubricOk(current)) return unavailable;
  const next = JSON.stringify(action === 'save' ? feedback : current), now = iso();
  const statements = [db.prepare('INSERT INTO ai_school_review_versions(delivery_id,version,request_id,actor_id,state,origin,feedback,reason,created_at) SELECT ?1,?2+1,?3,?4,?5,?6,?7,?8,?9 WHERE (SELECT max(version) FROM ai_school_review_versions WHERE delivery_id=?1)=?2 AND EXISTS(SELECT 1 FROM entregas_turma WHERE id=?1 AND status=?10) ON CONFLICT DO NOTHING')
    .bind(id, version, request, actor.id, NEXT[action], v.origin, next, action === 'reject' ? reason : null, now, d.status)];
  if (action === 'publish') statements.push(db.prepare("UPDATE entregas_turma SET feedback=?2,status='corrigida_professora',corrigido_em=?3 WHERE id=?1 AND changes()=1").bind(id, next, now));
  const [written] = await db.batch(statements);
  if (action === 'publish' && written.meta.changes === 1) await published();
  return written.meta.changes === 1 ? { state: 'committed', version: version + 1 } : { state: 'conflict' };
}

export const requireMfa = actor => { if (actor.staff && actor.aal < 2) fail(403, 'mfa_required'); };
