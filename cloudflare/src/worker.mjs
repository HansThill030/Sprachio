// Same-origin API for the Cloudflare build. Static files are served by Workers Assets, not by this code.
import { createHandler, boundedJson, validateInput, ApiError } from '../../supabase/functions/gemini-proxy-v2/handler.mjs';
import { authRoute, googleCallback, loadActor, cleanup, patient, fail } from './auth.mjs';
import { dataRoute } from './data.mjs';
import * as school from './school.mjs';
import { practiceRequest, generate, provider } from './ai.mjs';
import { adminRoute, exportData } from './admin.mjs';
import { deliver, sendMail } from './mail.mjs';
import { care } from './care.mjs';
import { appRoute } from './aula.mjs';

const MAX_BODY = 256 * 1024;
const LOST = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Não achamos esta página · Sprachio</title>
<script src="/app/tema.js"></script><link rel="stylesheet" href="/app/tokens.css"><link rel="stylesheet" href="/app/pecas.css"><link rel="stylesheet" href="/app/telas.css"></head>
<body class="ve"><main class="ve-pagina ve-pilha"><h1 class="ve-titulo">Não achamos esta página</h1><p>O endereço pode ter mudado. Seus textos não foram afetados.</p><p class="ve-acoes"><a class="ve-botao cheio" href="/">Ir para o Início</a></p></main></body></html>`;

function aiHandler(c, actor, requestId, images) {
  const db = c.db, staffOnly = f => (...args) => { school.requireMfa(actor); return f(...args); };
  return createHandler({
    origins: [c.url.origin],
    authenticate: async () => ({ id: actor.id, is_anonymous: false, role: 'authenticated' }),
    authorizeClass: staffOnly(async (id, klass) => actor.staff && !!await db.prepare('SELECT 1 x FROM turmas WHERE id=?1 AND professor_id=?2').bind(klass, id).first()),
    schoolAttempt: staffOnly((id, delivery, request, action, feedback) => school.schoolAttempt(db, actor, delivery, request, action, feedback)),
    schoolReview: staffOnly((id, delivery, request, action, version, feedback, reason) => school.schoolReview(db, actor, delivery, request, action, version, feedback, reason, async () => {
      const pupil = await db.prepare('SELECT u.email FROM entregas_turma d JOIN "user" u ON u.id=d.aluno_id WHERE d.id=?1').bind(delivery).first();
      if (pupil) sendMail(c, pupil.email, 'feedback', c.url.origin + '/trainer-hub');
    })),
    privacyPreferences: async (user, request, action, ...rest) => {
      const again = action === 'delete' && await db.prepare("SELECT 1 x FROM privacy_requests WHERE user_id=?1 AND kind='delete' AND state='pending'").bind(user).first();
      const out = await school.privacyPreferences(db, user, request, action, ...rest);
      if (action === 'delete' && !again && out.state === 'requested') sendMail(c, actor.email, 'erasureAsked', c.url.origin + '/trainer-hub');
      return out;
    },
    privacyGate: (id, operation, scope) => { if (operation !== 'practice') school.requireMfa(actor); return school.privacyGate(db, actor, operation, scope, images.length > 0); },
    reserve: (...args) => school.reserveQuota(db, ...args),
    recordUsage: (...args) => school.recordUsage(db, provider(c.env), ...args),
    generate: input => generate(c, actor, { ...input, images, requestId })
  });
}
async function aiRoute(c, actor, practice) {
  if (c.request.method !== 'POST') fail(405, 'method_not_allowed');
  const headers = { 'Content-Type': 'application/json', Origin: c.url.origin, Authorization: 'Bearer cookie-session' };
  let body = await boundedJson(c.request, 6 * 1024 * 1024), images = [];
  if (practice) body = { request_id: body?.request_id ?? crypto.randomUUID(), operation: 'practice', ...practiceRequest(body) };
  else if (body?.operation === 'practice') fail(400, 'invalid_practice_request');
  if (body?.operation === 'practice' && body.images) {
    // The shared handler refuses photos. Check them with its own validator, then pass them beside it.
    images = validateInput(body).images;
    const { images: _, ...rest } = body;
    body = rest;
  }
  return aiHandler(c, actor, body?.request_id, images)(new Request(c.url, { method: 'POST', headers, body: JSON.stringify(body) }));
}
export const RPC = {
  sprach_join_class: (c, a, b) => school.joinClass(c.db, a, b?.p_code),
  sprach_class_requests: (c, a, b) => school.classRequests(c.db, a, b?.p_turma),
  async sprach_answer_request(c, a, b) {
    const done = await school.answerRequest(c.db, a, b?.p_turma, b?.p_user, b?.p_accept);
    if (done) c.waitUntil((async () => { // the answer is saved; a problem with the mail must not undo it on screen
      const u = await c.db.prepare('SELECT email,EXISTS(SELECT 1 FROM turma_membros WHERE turma_id=?2 AND user_id=?1) member FROM "user" WHERE id=?1').bind(b.p_user, b.p_turma).first();
      if (u && !!u.member === b.p_accept) await deliver(c, u.email, b.p_accept ? 'accepted' : 'refused', c.url.origin + '/trainer-hub');
    })());
    return done;
  },
  sprach_remove_member: (c, a, b) => school.removeMember(c.db, a, b?.p_class, b?.p_member),
  sprach_class_access: (c, a, b) => school.classAccess(c.db, a, b?.p_class, b?.p_action)
};

async function route(c) {
  const { request, url } = c, parts = url.pathname.split('/').slice(1);
  if (url.pathname === '/api/health' && request.method === 'GET') {
    await c.db.prepare('SELECT 1').first();
    return { ok: true };
  }
  if (url.pathname === '/api/auth/callback/google' && request.method === 'GET') return googleCallback(c);
  if (parts[0] !== 'api' || parts[1] !== 'v1' || !parts[2] || parts.length > 4) fail(404, 'not_found');
  const write = !['GET', 'HEAD'].includes(request.method);
  // CSRF: SameSite=Lax cookie plus an exact Origin match on every write.
  if (write && request.headers.get('origin') !== url.origin) fail(403, 'origin_denied');
  if (write && request.method !== 'DELETE' && !(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) fail(415, 'json_required');
  const [, , area, name] = parts;
  const read = async () => write && request.method !== 'DELETE' ? boundedJson(request, MAX_BODY) : null;
  if (area === 'auth' && name) return authRoute(c, name, write ? await read() || {} : null);

  const actor = await loadActor(c);
  if (!actor) fail(401, 'authentication_required');
  // Another tab may have signed in somebody else: what this page still holds belongs to the person before.
  const page = request.headers.get('x-conta');
  if (page && page !== actor.id) fail(409, 'account_changed');
  if (area === 'ai' && !name) return aiRoute(c, actor, false);
  if (area === 'practice' && !name) return aiRoute(c, actor, true);
  if (area === 'export' && !name && request.method === 'GET') return exportData(c, actor);
  if (area === 'admin' && name) return adminRoute(c, actor, name, await read());
  if (area === 'app' && name) return appRoute(c, actor, name, await read());
  if (area === 'rpc') {
    if (request.method !== 'POST' || !Object.hasOwn(RPC, name || '')) fail(404, 'not_found');
    return RPC[name](c, actor, await read());
  }
  if (name) fail(404, 'not_found');
  return dataRoute(c, area, actor, await read());
}

export default {
  scheduled: (event, env, ctx) => ctx.waitUntil(care(env, cleanup)),
  async fetch(request, env, ctx) {
    const url = new URL(request.url), id = crypto.randomUUID(), started = Date.now(), cookies = [];
    const c = {
      request, url, env, id, db: patient(env.DB), status: 200,
      ip: request.headers.get('cf-connecting-ip') || 'local',
      setCookie: v => cookies.push(v), waitUntil: p => ctx.waitUntil(p)
    };
    let response, code;
    // Files answer before this code runs; what arrives here and is not the API has no page.
    if (!url.pathname.startsWith('/api/') && request.method === 'GET') return new Response(LOST, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'same-origin', 'Strict-Transport-Security': 'max-age=31536000', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
    try {
      const out = await route(c);
      response = out instanceof Response ? new Response(out.body, out)
        : c.status === 204 ? new Response(null, { status: 204 })
        : new Response(JSON.stringify(out), { status: c.status });
    } catch (error) {
      const known = error instanceof ApiError;
      code = known ? error.code : 'service_unavailable';
      response = new Response(JSON.stringify({ error: code }), { status: known ? error.status : 503 });
      if (!known) console.error(JSON.stringify({ event: 'unhandled', id, type: error?.name, message: String(error?.message).slice(0, 200) }));
    }
    const h = response.headers;
    if (response.body && (response.status < 300 || response.status >= 400)) h.set('Content-Type', 'application/json');
    h.set('Cache-Control', 'no-store');
    h.set('X-Content-Type-Options', 'nosniff');
    h.set('X-Robots-Tag', 'noindex, nofollow');
    h.set('Strict-Transport-Security', 'max-age=31536000');
    h.set('X-Request-Id', id);
    for (const v of cookies) h.append('Set-Cookie', v);
    // Path only: query strings and bodies can hold personal data.
    console.log(JSON.stringify({ id, method: request.method, path: url.pathname, status: response.status, code, ms: Date.now() - started }));
    return response;
  }
};
