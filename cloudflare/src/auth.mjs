// Sessions, cookies, password sign-in and Google come from Better Auth. This file keeps the routes the pages
// call and adds what the library does not give us: accounts created only after the mailbox confirms,
// single-use hashed links shared with operator invites, and a staff factor bound to the session (aal 2).
import { betterAuth } from 'better-auth';
import { createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { ApiError } from '../../supabase/functions/gemini-proxy-v2/handler.mjs';
import { iso } from './day.mjs';
export { iso };
import { deliver, mailer, sendMail } from './mail.mjs';

const enc = new TextEncoder();
const DAY = 86400000;
const PBKDF2_ROUNDS = 100000; // Workers runtime maximum
const SLOT_MS = 15 * 60000;
const STAFF_MS = 12 * 3600000;
export const fail = (status, code) => { throw new ApiError(status, code); };
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g) || [], h => parseInt(h, 16));
const random = n => crypto.getRandomValues(new Uint8Array(n));
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ROUNDS }, key, 256));
}
export async function hashPassword(password) {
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

/* ---------- Better Auth ---------- */
// Server-only endpoint: the worker never routes it, so aal and userId cannot come from a browser.
const sprachSession = {
  id: 'sprach-session',
  endpoints: {
    openSession: createAuthEndpoint('/sprach/open-session', { method: 'POST' }, async ctx => {
      const { user, aal } = ctx.body;
      const session = await ctx.context.internalAdapter.createSession(user.id, false, { aal }, true);
      await setSessionCookie(ctx, { session, user });
      return ctx.json({ ok: true });
    })
  }
};
// With about 500 pupils saving in the same minute D1 answers "overloaded" for some seconds. Such a statement
// never ran, so waiting and sending it again is safe for writes too. Any other error passes through.
export function patient(db) {
  const again = async run => {
    for (let wait = 300; ; wait *= 2) try { return await run(); } catch (e) {
      if (wait > 5000 || !/D1 DB is overloaded/.test(e?.message)) throw e;
      await new Promise(r => setTimeout(r, wait * (0.5 + Math.random())));
    }
  };
  const wrap = inner => ({ inner, bind: (...a) => wrap(inner.bind(...a)), ...Object.fromEntries(['first', 'all', 'run', 'raw'].map(f => [f, (...a) => again(() => inner[f](...a))])) });
  return { prepare: sql => wrap(db.prepare(sql)), batch: list => again(() => db.batch(list.map(s => s.inner))), exec: sql => db.exec(sql) };
}
const instances = new WeakMap(); // per D1 binding; holds configuration only, never request data
function library(c) {
  const { env, url } = c, open = env.OPEN_SIGNUP === 'yes', google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET;
  if (typeof env.AUTH_SECRET !== 'string' || env.AUTH_SECRET.length < 32) fail(503, 'auth_not_configured');
  const key = url.origin + '|' + (google ? env.GOOGLE_CLIENT_ID : '');
  if (!instances.has(env.DB)) instances.set(env.DB, new Map());
  const cache = instances.get(env.DB);
  if (!cache.has(key)) {
    const secure = url.protocol === 'https:';
    cache.set(key, betterAuth({
      baseURL: url.origin, basePath: '/api/auth', secret: env.AUTH_SECRET, database: patient(env.DB),
      trustedOrigins: [url.origin], logger: { disabled: true }, telemetry: { enabled: false },
      rateLimit: { enabled: false }, // limits live in limit(), on D1, for the only routes that are exposed
      emailAndPassword: { enabled: true, disableSignUp: true, requireEmailVerification: true, maxPasswordLength: 128, password: { hash: hashPassword, verify: ({ hash, password }) => checkPassword(password, hash) } },
      session: { expiresIn: 7 * DAY / 1000, updateAge: DAY / 1000, additionalFields: { aal: { type: 'number', defaultValue: 1, input: false } } },
      // The library fills in address and browser on its own; nothing here needs them.
      databaseHooks: {
        session: { create: { before: async session => ({ data: { ...session, ipAddress: null, userAgent: null } }) } },
        // One Google for each account: the same address with another Google behind it is somebody to ask about, not to let in.
        account: { create: { before: async account => !(account.providerId === 'google' && await patient(env.DB).prepare("SELECT 1 x FROM account WHERE userId=?1 AND providerId='google'").bind(account.userId).first()) && undefined } }
      },
      account: { encryptOAuthTokens: true, accountLinking: { enabled: true, requireLocalEmailVerified: true } },
      ...(google ? { socialProviders: { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: 'select_account', disableSignUp: !open } } } : {}),
      advanced: {
        useSecureCookies: false, // the library would add __Secure-; __Host- is stricter and set here
        defaultCookieAttributes: { secure, httpOnly: true, sameSite: 'lax', path: '/' },
        cookies: { session_token: { name: secure ? '__Host-sprach' : 'sprach' } },
        database: { generateId: () => crypto.randomUUID() },
        ipAddress: { disableIpTracking: true }
      },
      plugins: [sprachSession]
    }));
  }
  return cache.get(key);
}
const forward = (c, headers) => { for (const v of headers.getSetCookie()) c.setCookie(v); };
async function openSession(c, user, aal) {
  const res = await library(c).api.openSession({ body: { user, aal }, headers: c.request.headers, asResponse: true });
  if (!res.ok) fail(503, 'session_unavailable');
  forward(c, res.headers);
}
// Google returns here. No other library route is reachable from outside.
export const googleCallback = c => library(c).handler(c.request);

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
// limit(db, name, max, name, max, ...): all counters in one trip to the database.
export async function limit(db, ...pairs) {
  const slot = Math.floor(Date.now() / SLOT_MS), names = pairs.filter((_, i) => i % 2 === 0), max = pairs.filter((_, i) => i % 2);
  const rows = await db.batch(await Promise.all(names.map(async name =>
    db.prepare('INSERT INTO auth_rate(key,slot,hits) VALUES(?1,?2,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN slot=excluded.slot THEN hits+1 ELSE 1 END,slot=excluded.slot RETURNING hits').bind(await sha256(name), slot))));
  if (rows.some((r, i) => r.results[0].hits > max[i])) fail(429, 'too_many_attempts');
}
const newToken = () => hex(random(32));
// Links from a mail cannot be guessed; this bounds what trying costs. One counter per network, and a whole school may share one.
const linkLimit = c => limit(c.db, 'link-ip:' + network(c.ip), 300);
const cleanEmail = v => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  if (e.length > 254 || !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e)) fail(400, 'invalid_email');
  return e;
};
const cleanPassword = v => {
  if (typeof v !== 'string' || v.length < 12 || v.length > 128) fail(400, 'invalid_password');
  return v;
};
const cleanToken = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v) ? v : fail(400, 'invalid_token');
// One subscriber owns a whole IPv6 /64, so the last half of the address must not reset a limit.
export function network(ip) {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::').map(x => x ? x.split(':') : []);
  return (tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head).slice(0, 4).join(':');
}
// Failures count, successes do not: a whole school can sign in from one address.
const refund = async (db, names) => db.prepare('UPDATE auth_rate SET hits=max(0,hits-1) WHERE key IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(await Promise.all(names.map(sha256)))).run();
// Daily, from the cron trigger.
export const cleanup = db => db.batch([
  db.prepare('DELETE FROM session WHERE expiresAt<?1').bind(iso()),
  db.prepare('DELETE FROM verification WHERE expiresAt<?1').bind(iso()),
  db.prepare('DELETE FROM auth_rate WHERE slot<?1').bind(Math.floor(Date.now() / SLOT_MS) - 1),
  db.prepare('DELETE FROM mail_day WHERE day<?1').bind(iso(Date.now() - 30 * DAY).slice(0, 10)),
  db.prepare('DELETE FROM uso_diario WHERE dia<?1').bind(iso(Date.now() - 7 * DAY).slice(0, 10)),
  db.prepare('DELETE FROM versoes WHERE em<?1').bind(iso(Date.now() - 30 * DAY)),
  db.prepare('DELETE FROM avisos WHERE criado_em<?1').bind(iso(Date.now() - 120 * DAY)),
  db.prepare('DELETE FROM convites WHERE vence_em<?1').bind(iso(Date.now() - 30 * DAY)) // the address of someone who never came
]);
export const publicUser = a => ({ id: a.id, email: a.email, name: a.name, role: a.role });

// The role is read from D1 on every request; nothing about identity comes from the client.
export async function loadActor(c) {
  const { headers, response } = await library(c).api.getSession({ headers: c.request.headers, returnHeaders: true });
  if (!response) return null;
  forward(c, headers);
  const { user, session } = response, find = () => c.db.prepare('SELECT role,suspended_at FROM perfis WHERE user_id=?1').bind(user.id).first();
  let row = await find();
  if (!row) { // first visit through Google
    await c.db.prepare("INSERT INTO perfis(user_id,nome,role,updated_at) VALUES(?1,?2,'student',?3) ON CONFLICT DO NOTHING").bind(user.id, String(user.name || '').slice(0, 80), iso()).run();
    row = await find();
  }
  if (row.suspended_at) return null;
  const staff = row.role === 'teacher' || row.role === 'admin';
  // The second factor lasts one school day, not as long as the session.
  const aal = session.aal === 2 && Date.now() - new Date(session.createdAt) > STAFF_MS ? 1 : session.aal;
  return { id: user.id, email: user.email, name: user.name, role: row.role, aal, staff, sessionId: session.id };
}

const otpUri = (email, secret) => 'otpauth://totp/Sprachio:' + encodeURIComponent(email) + '?secret=' + secret + '&issuer=Sprachio';
export async function askEmail(c, user, email) {
  await c.db.prepare('DELETE FROM verification WHERE identifier=?1').bind('email:' + user).run();
  return deliver(c, email, 'newEmail', c.url.origin + '/login#email=' + await putToken(c.db, 'email:' + user, email, 3600000));
}

/* ---------- E-mail and human check ---------- */
const requireMail = env => { if (!mailer(env)) fail(503, 'email_unavailable'); };
// With a secret configured a missing, invalid or unverifiable token always stops the request.
async function requireHuman(c, token) {
  if (!c.env.TURNSTILE_SECRET) return;
  if (typeof token !== 'string' || !token || token.length > 2048) fail(403, 'human_check_failed');
  let result;
  try {
    const res = await (c.env.TURNSTILE_FETCH || fetch)('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: c.env.TURNSTILE_SECRET, response: token, remoteip: c.ip })
    });
    result = await res.json();
  } catch { fail(503, 'human_check_unavailable'); }
  if (result.success !== true || result.hostname !== c.url.hostname) fail(403, 'human_check_failed');
}
export const putToken = async (db, identifier, value, ttl) => {
  const token = newToken();
  await db.prepare('INSERT INTO verification(id,identifier,value,expiresAt,createdAt,updatedAt) VALUES(?1,?2,?3,?4,?5,?5)')
    .bind(await sha256(token), identifier, value, iso(Date.now() + ttl), iso()).run();
  return token;
};

// What people do to their own account, on the record; right after the statement it tells about.
const own = (c, id, action) => c.db.prepare("INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,?3,?2,'{}',?4 WHERE changes()=1").bind(crypto.randomUUID(), id, action, iso());
const seen = (c, id) => c.db.prepare('UPDATE perfis SET ultima_entrada=?2 WHERE user_id=?1').bind(id, iso()).run();
// The 30-second step a code belongs to, or null.
async function stepOf(env, sealed, code) {
  const secret = await open(env, sealed), now = Math.floor(Date.now() / 30000);
  for (const s of [now + 1, now, now - 1]) if (await totpCode(secret, s) === code) return s;
  return null;
}
// Asked again before an action with consequences. Each code opens one action: the step is taken in the same statement that checks it.
export async function confirmCode(c, a, code) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) fail(400, 'invalid_code');
  const counter = 'confirm:' + a.id;
  await limit(c.db, counter, 10);
  const row = await c.db.prepare('SELECT secret FROM auth_totp WHERE userId=?1 AND confirmed=1').bind(a.id).first();
  const step = row && await stepOf(c.env, row.secret, code);
  if (!step || (await c.db.prepare('UPDATE auth_totp SET lastStep=?2 WHERE userId=?1 AND confirmed=1 AND lastStep<?2 AND secret=?3').bind(a.id, step, row.secret).run()).meta.changes !== 1) fail(401, 'invalid_code');
  await refund(c.db, [counter]);
}
const signedIn = async (c, staff) => {
  const a = await loadActor(c);
  if (!a) fail(401, 'authentication_required');
  if (staff && !a.staff) fail(403, 'denied');
  if (a.staff && a.aal < 2) fail(403, 'mfa_required');
  return a;
};
const inviteOf = async (c, token) => {
  const id = await sha256(cleanToken(token));
  await linkLimit(c);
  const row = await c.db.prepare("SELECT v.id token,i.* FROM verification v JOIN convites i ON 'invite:'||i.id=v.identifier WHERE v.id=?1 AND v.expiresAt>?2 AND i.aceito_em IS NULL AND i.cancelado_em IS NULL").bind(id, iso()).first();
  return row || fail(400, 'invalid_token');
};

// An institution invited somebody who already has an account: signed in to it, they accept and keep the one they have.
// The link alone opens nothing, and an invitation never changes the role of an account.
async function tie(c, b, i, has) {
  const a = await loadActor(c);
  if (a?.id !== has.id || (i.papel === 'student' ? 'student' : 'teacher') !== a.role) fail(409, 'account_exists');
  if (a.staff && a.aal < 2) fail(403, 'mfa_required');
  if (i.papel === 'student') {
    const faixa = has.faixa || b.faixa;
    if (!['adulto', 'menor'].includes(faixa)) fail(400, 'invalid_field');
    if (faixa === 'menor' && !i.autorizado_em) fail(403, 'guardian_required');
  }
  const now = iso(), won = 'EXISTS(SELECT 1 FROM convites WHERE id=?1 AND aceito_em=?2)';
  const [done] = await c.db.batch([
    c.db.prepare('UPDATE convites SET aceito_em=?2 WHERE id=?1 AND aceito_em IS NULL AND cancelado_em IS NULL').bind(i.id, now),
    c.db.prepare("INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,'TIE_ACCEPT',?2,?3,?4 WHERE changes()=1").bind(crypto.randomUUID(), a.id, JSON.stringify({ instituicao: i.instituicao_id, papel: i.papel }), now),
    c.db.prepare('INSERT INTO vinculos(user_id,instituicao_id,papel,desde) SELECT ?3,?4,?5,?2 WHERE ' + won + ' ON CONFLICT DO NOTHING').bind(i.id, now, a.id, i.instituicao_id, i.papel),
    c.db.prepare('DELETE FROM verification WHERE identifier=?3 AND ' + won).bind(i.id, now, 'invite:' + i.id)
  ]);
  if (done.meta.changes !== 1) fail(400, 'invalid_token');
  return { user: publicUser(a), aal: a.aal };
}

/* ---------- Routes ---------- */
const routes = {
  // Accounts begin with an invitation of the school (invite-accept). OPEN_SIGNUP=yes opens this door and the one through Google.
  async signup(c, b) {
    if (c.env.OPEN_SIGNUP !== 'yes') fail(403, 'invite_only');
    requireMail(c.env);
    const email = cleanEmail(b.email), password = cleanPassword(b.password);
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (!name || name.length > 80) fail(400, 'invalid_name');
    await requireHuman(c, b.human);
    await limit(c.db, 'signup-ip:' + network(c.ip), 600, 'signup:' + email, 10);
    const hash = await hashPassword(password);
    // After the answer, so its timing does not tell whether the address has an account.
    c.waitUntil((async () => {
    const exists = await c.db.prepare('SELECT 1 x FROM "user" WHERE email=?1').bind(email).first();
    if (exists) await deliver(c, email, 'exists', c.url.origin + '/login');
    else {
      const token = await putToken(c.db, 'signup:' + email, JSON.stringify({ email, name, hash }), DAY);
      await deliver(c, email, 'confirm', c.url.origin + '/login#verify=' + token);
    }
    })());
    return { ok: true };
  },
  async 'verify-email'(c, b) {
    // The link proves the mailbox, the password proves it is the same person: a stranger can also ask for a link
    // to this address, with a password of their own.
    const link = await sha256(cleanToken(b.token));
    await linkLimit(c);
    await limit(c.db, 'verify:' + link, 10);
    const row = await c.db.prepare("SELECT value FROM verification WHERE id=?1 AND identifier LIKE 'signup:%' AND expiresAt>?2").bind(link, iso()).first();
    if (!row) fail(400, 'invalid_token');
    const { email, name, hash } = JSON.parse(row.value);
    if (typeof b.password !== 'string' || b.password.length > 128 || !await checkPassword(b.password, hash)) fail(401, 'signup_password_mismatch');
    if (!await c.db.prepare('DELETE FROM verification WHERE id=?1 RETURNING id').bind(link).first()) fail(400, 'invalid_token');
    const id = crypto.randomUUID(), now = iso();
    if (await c.db.prepare('SELECT 1 x FROM "user" WHERE email=?1').bind(email).first()) fail(400, 'invalid_token');
    await c.db.batch([
      c.db.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)').bind(id, name, email, now),
      c.db.prepare("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?1,?2,'credential',?2,?3,?4,?4)").bind(crypto.randomUUID(), id, hash, now),
      c.db.prepare("INSERT INTO perfis(user_id,nome,role,updated_at) VALUES(?1,?2,'student',?3)").bind(id, name, now),
      c.db.prepare('DELETE FROM verification WHERE identifier=?1').bind('signup:' + email)
    ]);
    await openSession(c, { id, email, name, emailVerified: true }, 1);
    return { user: { id, email, name, role: 'student' }, aal: 1 };
  },
  async login(c, b) {
    const email = cleanEmail(b.email);
    if (typeof b.password !== 'string' || !b.password || b.password.length > 128) fail(400, 'invalid_password');
    await requireHuman(c, b.human); // before the counters, so junk requests cannot lock anybody out
    const place = network(c.ip), counters = ['login-ip:' + place, 'login:' + email + '|' + place, 'login:' + email];
    await limit(c.db, counters[0], 300, counters[1], 10);
    await limit(c.db, counters[2], 100); // second, so one network alone cannot lock an account everywhere
    const res = await library(c).api.signInEmail({ body: { email, password: b.password }, headers: c.request.headers, asResponse: true });
    if (!res.ok) fail(res.status >= 500 ? 503 : 401, res.status >= 500 ? 'service_unavailable' : 'invalid_credentials');
    const { user } = await res.json();
    const row = await c.db.prepare('SELECT role,suspended_at FROM perfis WHERE user_id=?1').bind(user.id).first();
    if (row?.suspended_at) {
      await c.db.prepare('DELETE FROM session WHERE userId=?1').bind(user.id).run();
      fail(403, 'account_suspended');
    }
    c.waitUntil(refund(c.db, counters));
    c.waitUntil(seen(c, user.id));
    forward(c, res.headers);
    return { user: publicUser({ ...user, role: row?.role || 'student' }), aal: 1 };
  },
  async google(c) {
    if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) fail(503, 'google_unavailable');
    await limit(c.db, 'google-ip:' + network(c.ip), 1000);
    const res = await library(c).api.signInSocial({ body: { provider: 'google', callbackURL: c.url.origin + '/auth-callback', errorCallbackURL: c.url.origin + '/login', disableRedirect: true }, headers: c.request.headers, asResponse: true });
    if (!res.ok) fail(503, 'google_unavailable');
    forward(c, res.headers);
    return { url: (await res.json()).url };
  },
  async logout(c) {
    const res = await library(c).api.signOut({ headers: c.request.headers, asResponse: true });
    if (!res.ok) fail(503, 'service_unavailable');
    forward(c, res.headers);
    return { ok: true };
  },
  async forgot(c, b) {
    requireMail(c.env);
    const email = cleanEmail(b.email);
    await requireHuman(c, b.human);
    await limit(c.db, 'forgot-ip:' + network(c.ip), 200, 'forgot:' + email, 5);
    c.waitUntil((async () => {
    const row = await c.db.prepare('SELECT id FROM "user" WHERE email=?1').bind(email).first();
    if (row) {
      const token = await putToken(c.db, 'reset:' + row.id, '', 3600000);
      await deliver(c, email, 'recover', c.url.origin + '/reset-password#token=' + token);
    }
    })());
    return { ok: true };
  },
  async 'reset-check'(c, b) {
    const id = await sha256(cleanToken(b.token));
    await linkLimit(c);
    const row = await c.db.prepare("SELECT identifier FROM verification WHERE id=?1 AND identifier LIKE 'reset:%' AND expiresAt>?2").bind(id, iso()).first();
    return row ? { user: { id: row.identifier.slice(6) } } : fail(400, 'invalid_token');
  },
  async reset(c, b) {
    const password = cleanPassword(b.password), id = await sha256(cleanToken(b.token));
    const { user } = await routes['reset-check'](c, b);
    const hash = await hashPassword(password), at = iso(), valid = 'EXISTS(SELECT 1 FROM verification WHERE id=?2 AND expiresAt>?3)'; // the link itself goes last
    const [changed] = await c.db.batch([
      // Insert covers accounts that so far only used Google.
      c.db.prepare("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) SELECT ?5,u.id,'credential',u.id,?2,?4,?4 FROM \"user\" u WHERE u.id=?1 AND EXISTS(SELECT 1 FROM verification WHERE id=?3 AND expiresAt>?4) ON CONFLICT(providerId,accountId) DO UPDATE SET password=excluded.password,updatedAt=excluded.updatedAt").bind(user.id, hash, id, at, crypto.randomUUID()),
      own(c, user.id, 'PASSWORD_RESET'),
      c.db.prepare('DELETE FROM session WHERE userId=?1 AND ' + valid).bind(user.id, id, at),
      c.db.prepare('DELETE FROM verification WHERE identifier IN(?1,?4) AND ' + valid).bind('reset:' + user.id, id, at, 'email:' + user.id) // a change of address still open may be a stranger's
    ]);
    if (changed.meta.changes !== 1) fail(400, 'invalid_token');
    const owner = await c.db.prepare('SELECT email FROM "user" WHERE id=?1').bind(user.id).first();
    sendMail(c, owner.email, 'passwordChanged');
    return { ok: true };
  },
  /* invitation: the link proves the mailbox, so nothing is stored about the person before they accept */
  async 'invite-check'(c, b) {
    const i = await inviteOf(c, b.token);
    return { email: i.email, papel: i.papel, vence_em: i.vence_em, autorizado: !!i.autorizado_em };
  },
  async 'invite-accept'(c, b) {
    const i = await inviteOf(c, b.token), has = i.instituicao_id && await c.db.prepare('SELECT u.id,p.role,p.faixa FROM "user" u JOIN perfis p ON p.user_id=u.id WHERE u.email=?1').bind(i.email).first();
    if (has) return tie(c, b, i, has);
    const nome = typeof b.name === 'string' ? b.name.trim() : '', student = i.papel === 'student';
    if (!nome || nome.length > 80) fail(400, 'invalid_name');
    if (student && !['adulto', 'menor'].includes(b.faixa)) fail(400, 'invalid_field');
    if (student && b.faixa === 'menor' && !i.autorizado_em) fail(403, 'guardian_required');
    const hash = await hashPassword(cleanPassword(b.password)), id = crypto.randomUUID(), now = iso();
    if (await c.db.prepare('SELECT 1 x FROM "user" WHERE email=?1').bind(i.email).first()) fail(409, 'account_exists');
    const won = 'EXISTS(SELECT 1 FROM "user" WHERE id=?1)';
    const [made] = await c.db.batch([
      c.db.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) SELECT ?1,?2,?3,1,?4,?4 WHERE EXISTS(SELECT 1 FROM convites WHERE id=?5 AND aceito_em IS NULL AND cancelado_em IS NULL) ON CONFLICT DO NOTHING').bind(id, nome, i.email, now, i.id),
      c.db.prepare("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) SELECT ?2,?1,'credential',?1,?3,?4,?4 WHERE " + won).bind(id, crypto.randomUUID(), hash, now),
      c.db.prepare('INSERT INTO perfis(user_id,nome,role,updated_at,ultima_entrada,faixa,autorizacao) SELECT ?1,?2,?3,?4,?4,?5,?6 WHERE ' + won).bind(id, nome, i.papel, now, student ? b.faixa : 'adulto', student && b.faixa === 'menor' ? JSON.stringify({ conferido_por: i.autorizado_por, em: i.autorizado_em }) : null),
      c.db.prepare('INSERT INTO vinculos(user_id,instituicao_id,papel,desde) SELECT ?1,?2,?3,?4 WHERE ?2 IS NOT NULL AND ' + won).bind(id, i.instituicao_id, i.papel, now),
      c.db.prepare('UPDATE convites SET aceito_em=?2 WHERE id=?3 AND ' + won).bind(id, now, i.id),
      c.db.prepare('DELETE FROM verification WHERE identifier=?2 AND ' + won).bind(id, 'invite:' + i.id)
    ]);
    if (made.meta.changes !== 1) fail(400, 'invalid_token');
    await openSession(c, { id, email: i.email, name: nome, emailVerified: true }, 1);
    return { user: { id, email: i.email, name: nome, role: i.papel }, aal: 1 };
  },
  async 'password-change'(c, b) {
    const a = await signedIn(c), password = cleanPassword(b.password), counter = 'password:' + a.id;
    await limit(c.db, counter, 10);
    const row = await c.db.prepare("SELECT password FROM account WHERE userId=?1 AND providerId='credential'").bind(a.id).first();
    if (typeof b.current !== 'string' || b.current.length > 128 || !await checkPassword(b.current, row?.password)) fail(401, 'invalid_credentials');
    await c.db.batch([
      c.db.prepare("UPDATE account SET password=?2,updatedAt=?3 WHERE userId=?1 AND providerId='credential'").bind(a.id, await hashPassword(password), iso()),
      c.db.prepare('DELETE FROM session WHERE userId=?1 AND id<>?2').bind(a.id, a.sessionId),
      c.db.prepare('DELETE FROM verification WHERE identifier IN(?1,?2)').bind('reset:' + a.id, 'email:' + a.id)
    ]);
    await refund(c.db, [counter]);
    sendMail(c, a.email, 'passwordChanged');
    return { ok: true };
  },
  async 'sessions-close'(c) {
    const a = await signedIn(c);
    const r = await c.db.prepare('DELETE FROM session WHERE userId=?1 AND id<>?2').bind(a.id, a.sessionId).run();
    return { closed: r.meta.changes };
  },
  // The new address counts only after its own link was opened. Staff ask an administrator.
  async 'email-change'(c, b) {
    const a = await signedIn(c), email = cleanEmail(b.email);
    if (a.staff) fail(403, 'denied');
    requireMail(c.env);
    await limit(c.db, 'email:' + a.id, 5);
    const row = await c.db.prepare("SELECT password FROM account WHERE userId=?1 AND providerId='credential'").bind(a.id).first();
    if (typeof b.password !== 'string' || b.password.length > 128 || !await checkPassword(b.password, row?.password)) fail(401, 'invalid_credentials');
    await askEmail(c, a.id, email);
    return { ok: true };
  },
  async 'email-confirm'(c, b) {
    const id = await sha256(cleanToken(b.token));
    await linkLimit(c);
    const row = await c.db.prepare("SELECT identifier,value FROM verification WHERE id=?1 AND identifier LIKE 'email:%' AND expiresAt>?2").bind(id, iso()).first();
    if (!row) fail(400, 'invalid_token');
    const user = row.identifier.slice(6), before = await c.db.prepare('SELECT email FROM "user" WHERE id=?1').bind(user).first();
    if (!before) fail(400, 'invalid_token');
    const [done] = await c.db.batch([
      c.db.prepare('UPDATE "user" SET email=?2,updatedAt=?3 WHERE id=?1 AND NOT EXISTS(SELECT 1 FROM "user" WHERE email=?2)').bind(user, row.value, iso()),
      own(c, user, 'EMAIL_CHANGED'),
      c.db.prepare('UPDATE entregas_turma SET aluno_email=?2 WHERE aluno_id=?1 AND EXISTS(SELECT 1 FROM "user" WHERE id=?1 AND email=?2)').bind(user, row.value),
      c.db.prepare('DELETE FROM verification WHERE identifier IN(?1,?2) AND EXISTS(SELECT 1 FROM "user" WHERE id=?3 AND email=?4)').bind(row.identifier, 'reset:' + user, user, row.value)
    ]);
    if (done.meta.changes !== 1) fail(400, 'invalid_token');
    sendMail(c, before.email, 'emailChanged');
    return { ok: true };
  },
  // A new phone: the code of the present one opens the door, the code of the new one closes it.
  async 'totp-change'(c, b) {
    const a = await signedIn(c, true);
    if (b.confirm === undefined) {
      await confirmCode(c, a, b.code);
      const secret = random(20), shown = base32(secret);
      await c.db.prepare('UPDATE auth_totp SET novo=?2,novo_em=?3 WHERE userId=?1').bind(a.id, await seal(c.env, secret), iso()).run();
      return { secret: shown, uri: otpUri(a.email, shown) };
    }
    if (typeof b.confirm !== 'string' || !/^\d{6}$/.test(b.confirm)) fail(400, 'invalid_code');
    await limit(c.db, 'totp:' + a.id, 10);
    const row = await c.db.prepare('SELECT novo FROM auth_totp WHERE userId=?1 AND novo IS NOT NULL AND novo_em>?2').bind(a.id, iso(Date.now() - SLOT_MS)).first();
    if (!row) fail(409, 'too_late');
    const step = await stepOf(c.env, row.novo, b.confirm);
    if (step === null) fail(401, 'invalid_code');
    const r = await c.db.prepare('UPDATE auth_totp SET secret=novo,novo=NULL,novo_em=NULL,lastStep=?2,confirmado_em=?3 WHERE userId=?1 AND novo=?4').bind(a.id, step, iso(), row.novo).run();
    if (r.meta.changes !== 1) fail(409, 'too_late');
    await c.db.prepare('DELETE FROM session WHERE userId=?1 AND id<>?2').bind(a.id, a.sessionId).run();
    sendMail(c, a.email, 'factor');
    return { ok: true };
  },
  async 'totp-enroll'(c, b) {
    const a = await loadActor(c);
    if (!a) fail(401, 'authentication_required');
    if (!a.staff) fail(403, 'denied');
    if (await c.db.prepare('SELECT 1 x FROM auth_totp WHERE userId=?1 AND confirmed=1').bind(a.id).first()) fail(409, 'already_enrolled');
    // A stolen password alone must not be enough to bind a stranger's phone. Without a mail service the operator's invite link is the only proof.
    if (mailer(c.env)) {
      const mark = 'factor:' + a.id, idOf = code => sha256(mark + ':' + code);
      if (b?.mailCode === undefined) {
        await limit(c.db, 'factor-mail:' + a.id, 5);
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0'), now = iso();
        await c.db.batch([
          c.db.prepare('DELETE FROM verification WHERE identifier=?1').bind(mark),
          c.db.prepare("INSERT INTO verification(id,identifier,value,expiresAt,createdAt,updatedAt) VALUES(?1,?2,'',?3,?4,?4)").bind(await idOf(code), mark, iso(Date.now() + SLOT_MS), now)
        ]);
        if (!await deliver(c, a.email, 'code', code)) fail(503, 'email_unavailable');
        return { mailed: true };
      }
      if (typeof b.mailCode !== 'string' || !/^\d{6}$/.test(b.mailCode)) fail(400, 'invalid_code');
      await limit(c.db, 'factor-code:' + a.id, 10);
      if (!await c.db.prepare('DELETE FROM verification WHERE id=?1 AND identifier=?2 AND expiresAt>?3 RETURNING id').bind(await idOf(b.mailCode), mark, iso()).first()) fail(401, 'invalid_code');
    }
    const secret = random(20);
    // A confirmed factor is never replaced from here; recovery is an operator action.
    const r = await c.db.prepare('INSERT INTO auth_totp(userId,secret) VALUES(?1,?2) ON CONFLICT(userId) DO UPDATE SET secret=excluded.secret,lastStep=0 WHERE confirmed=0').bind(a.id, await seal(c.env, secret)).run();
    if (r.meta.changes !== 1) fail(409, 'already_enrolled');
    const text = base32(secret);
    return { secret: text, uri: otpUri(a.email, text) };
  },
  async 'totp-verify'(c, b) {
    const a = await loadActor(c);
    if (!a) fail(401, 'authentication_required');
    if (!a.staff) fail(403, 'denied');
    if (typeof b.code !== 'string' || !/^\d{6}$/.test(b.code)) fail(400, 'invalid_code');
    try { await limit(c.db, 'totp:' + a.id, 10); } catch (e) { // one line per hour is enough to warn the owner
      await c.db.prepare("INSERT INTO audit_logs(id,actor_id,action,target_user_id,metadata,created_at) SELECT ?1,?2,'TOTP_LOCKED',?2,'{}',?3 WHERE NOT EXISTS(SELECT 1 FROM audit_logs WHERE actor_id=?2 AND action='TOTP_LOCKED' AND created_at>?4)").bind(crypto.randomUUID(), a.id, iso(), iso(Date.now() - 3600000)).run();
      throw e;
    }
    const row = await c.db.prepare('SELECT secret FROM auth_totp WHERE userId=?1').bind(a.id).first();
    if (!row) fail(409, 'not_enrolled');
    const step = await stepOf(c.env, row.secret, b.code);
    if (step === null) fail(401, 'invalid_code');
    const first = !await c.db.prepare('SELECT 1 x FROM auth_totp WHERE userId=?1 AND confirmed=1').bind(a.id).first();
    const used = await c.db.prepare('UPDATE auth_totp SET lastStep=?2,confirmed=1,confirmado_em=coalesce(confirmado_em,?4) WHERE userId=?1 AND lastStep<?2 AND secret=?3').bind(a.id, step, row.secret, iso()).run();
    if (used.meta.changes !== 1) fail(401, 'invalid_code'); // replayed code
    await openSession(c, { id: a.id, email: a.email, name: a.name, emailVerified: true }, 2);
    await c.db.prepare('DELETE FROM session WHERE id=?1').bind(a.sessionId).run();
    if (first) sendMail(c, a.email, 'factor');
    c.waitUntil(seen(c, a.id));
    return { user: publicUser(a), aal: 2 };
  }
};

export async function authRoute(c, name, body) {
  if (c.request.method === 'GET' && name === 'config') {
    return { google: !!(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET), mail: !!mailer(c.env), turnstile: c.env.TURNSTILE_SECRET && c.env.TURNSTILE_SITE_KEY || null };
  }
  if (c.request.method === 'GET' && name === 'session') {
    const a = await loadActor(c);
    if (!a) return { user: null, aal: 0 };
    const enrolled = a.staff ? !!await c.db.prepare('SELECT 1 x FROM auth_totp WHERE userId=?1 AND confirmed=1').bind(a.id).first() : false;
    return { user: publicUser(a), aal: a.aal, enrolled };
  }
  if (c.request.method !== 'POST' || !Object.hasOwn(routes, name)) fail(404, 'not_found');
  return routes[name](c, body);
}
