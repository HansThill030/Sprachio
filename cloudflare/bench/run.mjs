// AI benchmark with invented texts only.
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node bench/run.mjs @cf/google/gemma-4-26b-a4b-it
//   AI_URL=https://.../v1/chat/completions AI_KEY=... node bench/run.mjs model-name      any provider with the OpenAI format
//   node bench/run.mjs --check     tests the scoring with fake models, no network
//   node bench/run.mjs --print     the same code as one function, for the Cloudflare connector
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { bench } from './core.mjs';

const file = p => new URL(p, import.meta.url), texts = JSON.parse(readFileSync(file('texts.json'))), truth = JSON.parse(readFileSync(file('../test/handwriting/truth.json')));
const RAW = 'https://raw.githubusercontent.com/HansThill030/Sprachio/migration/cloudflare-native/cloudflare/test/handwriting/', pages = link => Object.entries(truth).map(([id, { text }]) => ({ id, text, url: link(id + '.jpg') }));
const args = process.argv.slice(2), env = process.env;
if (args[0] === '--print') console.log(`async () => {\n${bench.toString()}\nreturn bench({ texts: ${JSON.stringify(texts)}, pages: ${JSON.stringify(pages(f => RAW + f))}, models: MODELS, ask: ASK });\n}`);
else if (args[0] === '--check') {
  const list = pages(f => f), good = { perfect: 1, blind: 0 };
  const ask = async (m, b) => {
    if (m === 'broken') throw new Error('offline');
    const u = b.messages[1].content;
    if (typeof u !== 'string') return { text: JSON.stringify({ text: good[m] ? list.find(p => p.url === u[1].image_url.url).text : '' }), neurons: 1 };
    const t = texts.find(t => t.text === JSON.parse(u.slice(u.indexOf('{'))).schuelertext);
    return { text: JSON.stringify({ niveau: t.level, korrekturen: good[m] ? t.errors.map(([k, g]) => ({ original: k, korrektur: g.replace(/^\((.*?)\|.*?\)/, '$1').replace(/[()]/g, ''), erklaerung: '' })) : [{ original: 'gibt es nicht', korrektur: 'x', erklaerung: '' }] }), neurons: 1 };
  };
  const { left, models: r } = await bench({ ask, texts, pages: list, models: ['perfect', 'blind', 'broken'] }), n = 2 * texts.length, gold = 2 * texts.reduce((n, t) => n + t.errors.length, 0);
  assert.equal(left, 0); assert.deepEqual([r.perfect.found, r.perfect.planted, r.perfect.wrong, r.perfect.misread, r.perfect.same], [gold, gold, 0, 0, `${texts.length + list.length}/${texts.length + list.length}`]);
  assert.deepEqual([r.blind.found, r.blind.invented, r.blind.misread === r.blind.words], [0, n, true]); assert.equal(r.broken.bad, r.broken.calls);
  console.log('scoring ok: ' + texts.length + ' texts, ' + gold / 2 + ' planted errors, ' + list.length + ' pages');
} else {
  if (!args.length || !(env.AI_URL || env.CLOUDFLARE_API_TOKEN)) { console.error('See the first lines of this file.'); process.exit(2); }
  const ask = async (m, body) => {
    const res = await fetch(env.AI_URL || `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${m}`, { method: 'POST', signal: AbortSignal.timeout(90000), headers: { Authorization: 'Bearer ' + (env.AI_URL ? env.AI_KEY : env.CLOUDFLARE_API_TOKEN), 'Content-Type': 'application/json' }, body: JSON.stringify(env.AI_URL ? { model: m, ...body } : body) });
    if (!res.ok) throw new Error(res.status + ' ' + (await res.text()).slice(0, 120));
    const j = await res.json(), r = j.result || j; return { text: r.choices?.[0]?.message?.content ?? r.response ?? '', neurons: r.usage?.neurons, tokens: r.usage?.completion_tokens };
  };
  console.log(JSON.stringify(await bench({ ask, texts, models: args, parallel: env.AI_URL ? 1 : 8, budget: 1800000, pages: pages(f => 'data:image/jpeg;base64,' + readFileSync(file('../test/handwriting/' + f)).toString('base64')) }), null, 1));
}
