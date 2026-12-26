// Cookie sessions on D1. Table layout follows Better Auth; see DECISIONS.md for why it is not used yet.
import { ApiError } from '../../supabase/functions/gemini-proxy-v2/handler.mjs';

const enc = new TextEncoder();
const DAY = 86400000;
const SESSION_MS = 7 * DAY;
const PBKDF2_ROUNDS = 100000; // Workers runtime maximum
const SLOT_MS = 15 * 60000;
export const fail = (status, code) => { throw new ApiError(status, code); };
export const iso = (ms = Date.now()) => new Date(ms).toISOString();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g) || [], h => parseInt(h, 16));
const random = n => crypto.getRandomValues(new Uint8Array(n));
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ROUNDS }, key, 256));
}
async function hashPassword(password) {
  const salt = random(16);
  return 'pbkdf2$' + hex(salt) + '$' + hex(await pbkdf2(password, salt));
}
async function checkPassword(password, stored) {
  // Unknown accounts still pay for one derivation, so timing does not reveal them.
  const [, salt, hash] = (stored || 'pbkdf2$' + '00'.repeat(16) + '$' + '00'.repeat(32)).split('$');
  const got = await pbkdf2(password, unhex(salt)), want = unhex(hash);
  let diff = got.length ^ want.length;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0 && !!stored;
}

/* ---------- TOTP (RFC 6238, SHA-1, 30 s, 6 digits) ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(bytes) {
  let bits = '', out = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out;
}
export function unbase32(text) {
  let bits = '';
  for (const c of text) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  return Uint8Array.from(bits.match(/.{8}/g) || [], b => parseInt(b, 2));
}
export async function totpCode(secret, step) {
  const msg = new DataView(new ArrayBuffer(8));
  msg.setUint32(4, step);
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new DataView(await crypto.subtle.sign('HMAC', key, msg.buffer));
  return String((mac.getUint32(mac.getUint8(19) & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
async function boxKey(env) {
  if (typeof env.AUTH_SECRET !== 'string' || env.AUTH_SECRET.length < 32) fail(503, 'auth_not_configured');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('totp:' + env.AUTH_SECRET)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, bytes) {
  const iv = random(12);
  return hex(iv) + '.' + hex(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await boxKey(env), bytes));
}
async function open(env, sealed) {
  const [iv, data] = sealed.split('.');
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(iv) }, await boxKey(env), unhex(data)));
}

/* ---------- Helpers ---------- */
async function limit(db, name, max) {
  const slot = Math.floor(Date.now() / SLOT_MS);
  const row = await db.prepare('INSERT INTO auth_rate(key,slot,hits) VALUES(?1,?2,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN slot=excluded.slot THEN hits+1 ELSE 1 END,slot=excluded.slot RETURNING hits')
    .bind(await sha256(name), slot).first();
  if (row.hits > max) fail(429, 'too_many_attempts');
}
const cookieName = url => url.protocol === 'https:' ? '__Host-sprach' : 'sprach';
function cookie(url, value, seconds) {
  return cookieName(url) + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + seconds + (url.protocol === 'https:' ? '; Secure' : '');
}
const newToken = () => hex(random(32));
const cleanEmail = v => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (e.length > 254 || !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e)) fail(400, 'invalid_email');
  return e;
};
const cleanPassword = v => {
  if (typeof v !== 'string' || v.length < 8 || v.length > 128) fail(400, 'invalid_password');
  return v;
};
const cleanToken = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v) ? v : fail(400, 'invalid_token');
export const publicUser = a => ({ id: a.id, email: a.email, name: a.name, role: a.role });

async function startSession(c, userId) {
  const token = newToken(), now = iso();
  await c.db.prepare('INSERT INTO session(id,userId,token,expiresAt,aal,createdAt,updatedAt) VALUES(?1,?2,?3,?4,1,?5,?5)')
    .bind(crypto.randomUUID(), userId, await sha256(token), iso(Date.now() + SESSION_MS), now).run();
  c.setCookie(cookie(c.url, token, SESSION_MS / 1000));
}
const readCookie = c => {
  const part = (c.request.headers.get('cookie') || '').split(/;\s*/).find(p => p.startsWith(cookieName(c.url) + '='));
  const token = part ? part.slice(part.indexOf('=') + 1) : '';
  return /^[0-9a-f]{64}$/.test(token) ? token : null;
};

// The role is read from D1 on every request; nothing about identity comes from the client.
export async function loadActor(c) {
  const token = readCookie(c);
  if (!token) return null;
  const hash = await sha256(token);
  const row = await c.db.prepare('SELECT s.expiresAt,s.aal,u.id,u.email,u.name,p.role FROM session s JOIN "user" u ON u.id=s.userId JOIN perfis p ON p.user_id=u.id WHERE s.token=?1 AND s.expiresAt>?2')
    .bind(hash, iso()).first();
  if (!row) return null;
  if (Date.parse(row.expiresAt) - Date.now() < SESSION_MS - DAY) {
    await c.db.prepare('UPDATE session SET expiresAt=?2,updatedAt=?3 WHERE token=?1').bind(hash, iso(Date.now() + SESSION_MS), iso()).run();
    c.setCookie(cookie(c.url, token, SESSION_MS / 1000));
  }
  const staff = row.role === 'teacher' || row.role === 'admin';
  return { id: row.id, email: row.email, name: row.name, role: row.role, aal: row.aal, staff, sessionHash: hash };
}

/* ---------- E-mail (send_email binding; absent means sign-up and reset are closed) ---------- */
const requireMail = env => { if (!env.EMAIL || !env.MAIL_FROM) fail(503, 'email_unavailable'); };
function sendMail(c, to, subject, text) {
  c.waitUntil(c.env.EMAIL.send({ from: c.env.MAIL_FROM, to, subject, text })
    .catch(() => console.log(JSON.stringify({ event: 'mail_failed', id: c.id }))));
}
const putToken = async (db, identifier, value, ttl) => {
  const token = newToken();
  await db.prepare('INSERT INTO verification(id,identifier,value,expiresAt,createdAt,updatedAt) VALUES(?1,?2,?3,?4,?5,?5)')
    .bind(await sha256(token), identifier, value, iso(Date.now() + ttl), iso()).run();
  return token;
};

/* ---------- Routes ---------- */
const routes = {
  async signup(c, b) {
    requireMail(c.env);
    const email = cleanEmail(b.email), password = cleanPassword(b.password);
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (!name || name.length > 80) fail(400, 'invalid_name');
    await limit(c.db, 'signup-ip:' + c.ip, 60);
    await limit(c.db, 'signup:' + email, 5);
    // Nothing is created until the mailbox owner confirms, so an address cannot be pre-claimed.
    const hash = await hashPassword(password);
    const exists = await c.db.prepare('SELECT 1 x FROM "user" WHERE email=?1').bind(email).first();
    if (exists) sendMail(c, email, 'Sprachio: você já tem uma conta', 'Alguém tentou criar uma conta com este e-mail. Se foi você, entre ou redefina a senha em ' + c.url.origin + '/login');
    else {
      const token = await putToken(c.db, 'signup:' + email, JSON.stringify({ email, name, hash }), DAY);
      sendMail(c, email, 'Sprachio: confirme seu e-mail', 'Confirme sua conta (válido por 24 horas): ' + c.url.origin + '/auth-callback#verify=' + token);
    }
    return { ok: true };
  },
  async 'verify-email'(c, b) {
    const row = await c.db.prepare("DELETE FROM verification WHERE id=?1 AND identifier LIKE 'signup:%' AND expiresAt>?2 RETURNING value")
      .bind(await sha256(cleanToken(b.token)), iso()).first();
    if (!row) fail(400, 'invalid_token');
    const { email, name, hash } = JSON.parse(row.value), id = crypto.randomUUID(), now = iso();
    if (await c.db.prepare('SELECT 1 x FROM "user" WHERE email=?1').bind(email).first()) fail(400, 'invalid_token');
    await c.db.batch([
      c.db.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)').bind(id, name, email, now),
      c.db.prepare("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?1,?2,'credential',?2,?3,?4,?4)").bind(crypto.randomUUID(), id, hash, now),
      c.db.prepare("INSERT INTO perfis(user_id,nome,role,updated_at) VALUES(?1,?2,'student',?3)").bind(id, name, now),
      c.db.prepare('DELETE FROM verification WHERE identifier=?1').bind('signup:' + email)
    ]);
    await startSession(c, id);
    return { user: { id, email, name, role: 'student' }, aal: 1 };
  },
  async login(c, b) {
    const email = cleanEmail(b.email);
    if (typeof b.password !== 'string' || !b.password || b.password.length > 128) fail(400, 'invalid_password');
    await limit(c.db, 'login-ip:' + c.ip, 200); // a whole school can share one address
    await limit(c.db, 'login:' + email, 10);
    const row = await c.db.prepare("SELECT u.id,u.email,u.name,p.role,a.password FROM \"user\" u JOIN perfis p ON p.user_id=u.id JOIN account a ON a.userId=u.id AND a.providerId='credential' WHERE u.email=?1 AND u.emailVerified=1").bind(email).first();
    if (!await checkPassword(b.password, row?.password)) fail(401, 'invalid_credentials');
    await startSession(c, row.id);
    c.waitUntil(c.db.batch([
      c.db.prepare('DELETE FROM session WHERE expiresAt<?1').bind(iso()),
      c.db.prepare('DELETE FROM verification WHERE expiresAt<?1').bind(iso()),
      c.db.prepare('DELETE FROM auth_rate WHERE slot<?1').bind(Math.floor(Date.now() / SLOT_MS) - 1)
    ]).catch(() => {}));
    return { user: publicUser(row), aal: 1 };
  },
  async logout(c) {
    const token = readCookie(c);
    if (token) await c.db.prepare('DELETE FROM session WHERE token=?1').bind(await sha256(token)).run();
    c.setCookie(cookie(c.url, '', 0));
    return { ok: true };
  },
  async forgot(c, b) {
    requireMail(c.env);
    const email = cleanEmail(b.email);
    await limit(c.db, 'forgot-ip:' + c.ip, 60);
    await limit(c.db, 'forgot:' + email, 5);
    const row = await c.db.prepare('SELECT id FROM "user" WHERE email=?1').bind(email).first();
    if (row) {
      const token = await putToken(c.db, 'reset:' + row.id, '', 3600000);
      sendMail(c, email, 'Sprachio: redefinir senha', 'Redefina sua senha (válido por 1 hora): ' + c.url.origin + '/reset-password#token=' + token);
    }
    return { ok: true };
  },
  async 'reset-check'(c, b) {
    const row = await c.db.prepare("SELECT identifier FROM verification WHERE id=?1 AND identifier LIKE 'reset:%' AND expiresAt>?2")
      .bind(await sha256(cleanToken(b.token)), iso()).first();
    return row ? { user: { id: row.identifier.slice(6) } } : fail(400, 'invalid_token');
  },
  async reset(c, b) {
    const password = cleanPassword(b.password), id = await sha256(cleanToken(b.token));
    const { user } = await routes['reset-check'](c, b);
    const hash = await hashPassword(password);
    const [changed] = await c.db.batch([
      c.db.prepare("UPDATE account SET password=?2,updatedAt=?4 WHERE userId=?1 AND providerId='credential' AND EXISTS(SELECT 1 FROM verification WHERE id=?3 AND expiresAt>?4)").bind(user.id, hash, id, iso()),
      c.db.prepare('DELETE FROM verification WHERE identifier=?1').bind('reset:' + user.id),
      c.db.prepare('DELETE FROM session WHERE userId=?1').bind(user.id)
    ]);
    if (changed.meta.changes !== 1) fail(400, 'invalid_token');
    return { ok: true };
  },
  async 'totp-enroll'(c) {
    const a = await loadActor(c);
    if (!a) fail(401, 'authentication_required');
    if (!a.staff) fail(403, 'denied');
    const secret = random(20);
    // A confirmed factor is never replaced from here; recovery is an operator action.
    const r = await c.db.prepare('INSERT INTO auth_totp(userId,secret) VALUES(?1,?2) ON CONFLICT(userId) DO UPDATE SET secret=excluded.secret,lastStep=0 WHERE confirmed=0').bind(a.id, await seal(c.env, secret)).run();
    if (r.meta.changes !== 1) fail(409, 'already_enrolled');
    const text = base32(secret);
    return { secret: text, uri: 'otpauth://totp/Sprachio:' + encodeURIComponent(a.email) + '?secret=' + text + '&issuer=Sprachio' };
  },
  async 'totp-verify'(c, b) {
    const a = await loadActor(c);
    if (!a) fail(401, 'authentication_required');
    if (!a.staff) fail(403, 'denied');
    if (typeof b.code !== 'string' || !/^\d{6}$/.test(b.code)) fail(400, 'invalid_code');
    await limit(c.db, 'totp:' + a.id, 10);
    const row = await c.db.prepare('SELECT secret FROM auth_totp WHERE userId=?1').bind(a.id).first();
    if (!row) fail(409, 'not_enrolled');
    const secret = await open(c.env, row.secret), now = Math.floor(Date.now() / 30000);
    let step = null;
    for (const s of [now - 1, now, now + 1]) if (await totpCode(secret, s) === b.code) step = s;
    if (step === null) fail(401, 'invalid_code');
    const used = await c.db.prepare('UPDATE auth_totp SET lastStep=?2,confirmed=1 WHERE userId=?1 AND lastStep<?2 AND secret=?3').bind(a.id, step, row.secret).run();
    if (used.meta.changes !== 1) fail(401, 'invalid_code'); // replayed code
    const token = newToken();
    await c.db.prepare('UPDATE session SET aal=2,token=?2,updatedAt=?3 WHERE token=?1').bind(a.sessionHash, await sha256(token), iso()).run();
    c.setCookie(cookie(c.url, token, SESSION_MS / 1000));
    return { user: publicUser(a), aal: 2 };
  }
};

export async function authRoute(c, name, body) {
  if (c.request.method === 'GET' && name === 'session') {
    const a = await loadActor(c);
    if (!a) return { user: null, aal: 0 };
    const enrolled = a.staff ? !!await c.db.prepare('SELECT 1 x FROM auth_totp WHERE userId=?1 AND confirmed=1').bind(a.id).first() : false;
    return { user: publicUser(a), aal: a.aal, enrolled };
  }
  if (c.request.method !== 'POST' || !Object.hasOwn(routes, name)) fail(404, 'not_found');
  return routes[name](c, body);
}
