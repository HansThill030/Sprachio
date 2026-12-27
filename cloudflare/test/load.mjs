// Load on the published staging site: classes of invented pupils arrive within one minute, work and save.
// No AI: 500 corrections would spend the free daily AI allowance twice. The operator inserts and removes the accounts.
import { mkdirSync, writeFileSync } from 'node:fs';
import { hashPassword } from '../src/auth.mjs';

const origin = process.env.STAGING, PASS = 'L-' + crypto.randomUUID(), out = new URL('../.local/', import.meta.url).pathname;
const pause = ms => new Promise(r => setTimeout(r, ms)), email = i => `carga${i}@example.test`;
mkdirSync(out, { recursive: true });
writeFileSync(out + 'journey-password', (await hashPassword(PASS)).slice(7));
writeFileSync(out + 'journey-links', '-');
const login = (i, password = PASS) => fetch(origin + '/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify({ email: email(i), password }) });
for (let i = 0; ; i++) { if ((await login(500)).ok) break; if (i > 25) throw new Error('accounts never appeared'); await pause(100000); }

for (const size of process.env.MESSAGE?.match(/\b\d+\b/g)?.map(Number) || [30, 100, 300, 500]) { // "500 pupils [load]" runs one size
  const seen = [], errors = {};
  const pupil = async i => {
    await pause(Math.random() * 60000);
    let cookie = '', me;
    const call = async (kind, method, path, body) => {
      const t = performance.now();
      let status = 0, data = null;
      try {
        const r = await fetch(origin + '/api/v1/' + path, { method, headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie, Prefer: 'resolution=merge-duplicates' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) });
        status = r.status; const text = await r.text(); try { data = JSON.parse(text); } catch { data = text; }
        const set = r.headers.getSetCookie().pop(); if (set) cookie = set.split(';')[0];
      } catch (e) { data = e.name; }
      seen.push({ kind, ms: performance.now() - t, bad: status < 200 || status > 299 });
      if (status < 200 || status > 299) { const k = kind + ' ' + status + ' ' + (data?.error || String(data).match(/error code: \d+|Worker exceeded[^<]{0,30}/)?.[0] || ''); errors[k] = (errors[k] || 0) + 1; }
      return data;
    };
    me = (await call('login', 'POST', 'auth/login', { email: email(i), password: PASS }))?.user;
    if (!me) return;
    const hub = () => Promise.all([call('read', 'GET', 'auth/session'), call('read', 'GET', 'historico?select=id,niveau,nivel_atingido,status,created_at&order=created_at.desc&limit=100'), call('read', 'GET', 'erros_aprendizagem?select=id,categoria,subcategoria,original,correto,created_at&order=created_at.desc&limit=150'), call('read', 'GET', 'turma_membros?user_id=eq.' + me.id + '&select=turma_id,turmas(id,nome)')]);
    await hub();
    for (let n = 0; n < 4; n++) {
      await pause(4000 + Math.random() * 8000);
      await call('save', 'POST', 'rascunhos', { user_id: me.id, niveau: 'B1', tipo_key: 'beitrag', schwierigkeit: 4, aufgaba_obj: { aufgabe: 'x' }, texto: 'Ich schreibe einen Text. '.repeat(10 + n * 10), segundos_restantes: 900 - n, atualizado_em: new Date().toISOString() });
    }
    await call('save', 'POST', 'historico', { user_id: me.id, niveau: 'B1', textsorte: 'Beitrag', schwierigkeit: 4, thema: 'Test', texto_aluno: 'Ich schreibe einen Text. '.repeat(40), nivel_atingido: 'B1', status: 'erreicht', erfuellung: 'x', aufbau: 'x', sprache: 'x', tipp: 'x', korrekturen: '[]' });
    await call('read', 'GET', 'historico?select=*&order=created_at.desc&limit=200');
    await call('logout', 'POST', 'auth/logout', {});
  };
  const from = new Date();
  await Promise.all(Array.from({ length: size }, (_, i) => pupil(i + 1)));
  const by = kind => { const l = seen.filter(x => x.kind === kind).map(x => x.ms).sort((a, b) => a - b); return l.length + ' p50=' + Math.round(l[l.length >> 1]) + ' p95=' + Math.round(l[Math.floor(l.length * .95)]) + ' max=' + Math.round(l.at(-1)); };
  process.stdout.write(`LOAD ${size} pupils ${from.toISOString()} ${((Date.now() - from) / 1000).toFixed(0)}s requests=${seen.length} failed=${seen.filter(x => x.bad).length} | login ${by('login')} | read ${by('read')} | save ${by('save')} | ${JSON.stringify(errors)}\n`);
  await pause(75000); // so that the minutes of two rounds do not mix in the metrics
}
