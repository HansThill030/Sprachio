// node cloudflare/test/google.mjs — the whole way through Google with the real library: only Google's own answer is invented.
import assert from 'node:assert/strict';
import app from '../src/worker.mjs';
import { iso } from '../src/auth.mjs';
import { localD1, AUTH_SECRET } from './local.mjs';

const say = console.log, origin = 'https://sprach.test', DB = localD1(), net = globalThis.fetch;
console.log = () => {};
const env = { DB, AUTH_SECRET, GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret' }, ctx = { waitUntil: () => {} };
const sql = (q, ...a) => DB.prepare(q).bind(...a), n = async (q, ...a) => (await sql('SELECT count(*) n FROM ' + q, ...a).first()).n;
let perfil, pedido;
globalThis.fetch = async (u, o) => {
  if (String(u?.url || u) !== 'https://oauth2.googleapis.com/token') throw new Error('unexpected address ' + (u?.url || u));
  pedido = new URLSearchParams(String(o?.body ?? await u.text()));
  const part = x => Buffer.from(JSON.stringify(x)).toString('base64url'), now = Math.floor(Date.now() / 1000);
  return Response.json({ access_token: 'a', token_type: 'Bearer', expires_in: 3600, scope: 'openid email profile', id_token: part({ alg: 'RS256', kid: 'x' }) + '.' + part({ iss: 'https://accounts.google.com', aud: 'test-client', iat: now, exp: now + 3600, ...perfil }) + '.x' });
};
async function pessoa(email, role = 'student', extra = '') {
  const id = crypto.randomUUID();
  await sql('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)', id, email.split('@')[0], email, iso()).run();
  await sql('INSERT INTO perfis(user_id,nome,role' + (extra ? ',suspended_at' : '') + ') VALUES(?1,?2,?3' + (extra ? ",'" + iso() + "'" : '') + ')', id, email, role).run();
  return id;
}
// Returns who is signed in at the end, as the site sees it.
async function entra(quem) {
  perfil = { name: 'Nome do Google', email_verified: true, ...quem };
  const jar = new Map(), put = r => { for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split(/=(.*)/s); if (v) jar.set(k, v); else jar.delete(k); } return r; }, cookie = () => [...jar].map(x => x.join('=')).join('; ');
  const go = put(await app.fetch(new Request(origin + '/api/v1/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: '{}' }), env, ctx)), state = new URL((await go.json()).url).searchParams.get('state');
  const back = put(await app.fetch(new Request(origin + '/api/auth/callback/google?code=um-codigo&state=' + state, { headers: { Cookie: cookie() } }), env, ctx));
  const s = await (await app.fetch(new Request(origin + '/api/v1/auth/session', { headers: { Cookie: cookie() } }), env, ctx)).json();
  const conta = await app.fetch(new Request(origin + '/api/v1/app/conta', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie() }, body: '{}' }), env, ctx);
  return { user: s.user?.id ?? null, aal: s.aal, to: back.headers.get('location'), conta: conta.status };
}
try {
  const ana = await pessoa('ana@example.test'), prof = await pessoa('prof@example.test', 'teacher'), fora = await pessoa('fora@example.test', 'student', 'suspensa');
  let r = await entra({ sub: '1', email: 'ana@example.test' });
  assert.deepEqual([r.user, r.conta, r.to], [ana, 200, origin + '/auth-callback'], 'an account with this address opens'); assert.ok(pedido.get('code_verifier')?.length > 40 && pedido.get('redirect_uri') === origin + '/api/auth/callback/google');
  assert.equal((await entra({ sub: '1', email: 'ana@example.test' })).user, ana, 'and the next time'); assert.equal(await n('account WHERE userId=?1', ana), 1);
  assert.equal((await entra({ sub: '1', email: 'outro-nome@example.test' })).user, ana, 'Google knows the person by number, not by address');
  const antes = await n('session');
  r = await entra({ sub: '2', email: 'ana@example.test' });
  assert.deepEqual([r.user, r.conta], [null, 401], 'another Google with the same address does not open it'); assert.ok(r.to.startsWith(origin + '/login'), r.to); assert.equal(await n('account WHERE userId=?1', ana), 1);
  r = await entra({ sub: '3', email: 'ninguem@example.test' });
  assert.equal(r.user, null, 'no account is made while sign-up is closed'); assert.equal(await n('"user"'), 3); assert.ok(r.to.startsWith(origin + '/login'), r.to);
  const bia = await pessoa('bia@example.test');
  assert.equal((await entra({ sub: '4', email: 'bia@example.test', email_verified: false })).user, null, 'an address Google did not check'); assert.equal(await n('account WHERE userId=?1', bia), 0);
  await sql('UPDATE "user" SET emailVerified=0 WHERE id=?1', bia).run();
  assert.equal((await entra({ sub: '4', email: 'bia@example.test' })).user, null, 'an address we did not check');
  assert.equal(await n('session'), antes, 'none of them left a session');
  r = await entra({ sub: '5', email: 'prof@example.test' });
  assert.deepEqual([r.user, r.aal, r.conta], [prof, 1, 403], 'a teacher still needs the second factor');
  assert.equal((await entra({ sub: '6', email: 'fora@example.test' })).user, null, 'a suspended account stays closed');
  say('the way through Google: ok');
} finally { globalThis.fetch = net; }
