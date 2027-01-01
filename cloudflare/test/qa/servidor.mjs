// The site on this machine for the acceptance suite: the project's own test server, plus invented people and planned trouble.
import app from '../../src/worker.mjs';
import { hashPassword, totpCode, unbase32, iso } from '../../src/auth.mjs';
import { localD1, serve, AUTH_SECRET } from '../local.mjs';

export const SENHA = 'Senha-inventada-QA-1';
// A photo of nothing: one pixel.
export const FOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2Z0AAAAASUVORK5CYII=', 'base64');

const diz = console.log;
console.log = (l, ...r) => { if (!String(l).startsWith('{"')) diz(l, ...r); }; // one line for each request would bury the results

export async function comeca({ resend = false } = {}) { // resend: the e-mails go the way of the real service, up to its door
  const DB = localD1(), cartas = [], pedidos = [];
  let falhas = [];
  const env = { DB, AUTH_SECRET, AI_PROVIDER: 'mock', MAIL_FROM: 'qa@example.test', ALERT_EMAIL: 'dono@example.test', ALERT_TEST: 'yes', ...(resend ? { RESEND_API_KEY: 'inventada', RESEND_FETCH: async (u, o) => { const m = JSON.parse(o.body); cartas.push({ ...m, to: m.to[0] }); return new Response('{}'); } } : { EMAIL: { send: async m => { cartas.push(m); } } }) };
  const site = await serve({ async fetch(req, e, ctx) {
    const caminho = new URL(req.url).pathname, f = falhas.find(x => caminho.endsWith(x.caminho) && x.vezes > 0);
    pedidos.push(caminho);
    if (!f) return app.fetch(req, e, ctx);
    f.vezes--;
    if (f.espera) await new Promise(r => setTimeout(r, f.espera));
    if (f.chega) await app.fetch(req, e, ctx); // it arrives, but the answer does not
    if (f.cai) throw new Error('dropped');
    return f.status ? new Response(JSON.stringify(f.corpo ?? { error: 'service_unavailable' }), { status: f.status, headers: { 'Content-Type': 'application/json' } }) : app.fetch(req, e, ctx);
  } }, env);
  const sql = (q, ...a) => DB.prepare(q).bind(...a);
  return {
    site, origin: site.origin, close: site.close, sql, pedidos,
    // { caminho, vezes, espera, status, corpo, cai, chega }
    falha(f) { falhas.push({ vezes: 1, ...f }); },
    semFalhas() { falhas = []; pedidos.length = 0; },
    async carta(para) {
      for (const fim = Date.now() + 8000; Date.now() < fim; await new Promise(r => setTimeout(r, 80))) { const m = cartas.filter(x => x.to === para).pop(); if (m) return m; }
      throw new Error('no mail for ' + para);
    },
    async pessoa(email, nome, papel = 'student') {
      const id = crypto.randomUUID(), em = iso();
      await sql('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?1,?2,?3,1,?4,?4)', id, nome, email, em).run();
      await sql("INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES(?1,?2,'credential',?2,?3,?4,?4)", crypto.randomUUID(), id, await hashPassword(SENHA), em).run();
      await sql('INSERT INTO perfis(user_id,nome,role) VALUES(?1,?2,?3)', id, nome, papel).run();
      return id;
    },
    codigo: segredo => totpCode(unbase32(segredo), Math.floor(Date.now() / 30000))
  };
}
