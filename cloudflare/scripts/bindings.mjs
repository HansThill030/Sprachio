// What the next version is bound to. wrangler.jsonc names the resources and the plain values. Whatever else is on the live
// version, the owner put there by hand (RESEND_API_KEY, ALERT_EMAIL, ...): it goes along, and always as a secret, because
// wrangler prints plain values and our logs are public.
//   over the API: nextBindings(config, bindings of the live version, its id). See DEPLOYMENT.md, "O que o dono guardou no Worker".
//   node scripts/bindings.mjs settings.json   before `wrangler deploy`: stops if something would be lost or shown. Names only.
export const SECRETS = ['AUTH_SECRET', 'TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET', 'RESEND_API_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ALERT_EMAIL'];
export const readConfig = text => JSON.parse(text.replace(/(^|\s)\/\/.*$/gm, ''));

export function nextBindings(config, live, version) {
  const own = [
    { type: 'ai', name: config.ai.binding },
    ...Object.entries(config.vars).map(([name, text]) => ({ type: 'plain_text', name, text })),
    ...(config.kv_namespaces || []).map(k => ({ type: 'kv_namespace', name: k.binding, namespace_id: k.id })),
    ...config.d1_databases.map(d => ({ type: 'd1', name: d.binding, id: d.database_id })),
    ...config.r2_buckets.map(b => ({ type: 'r2_bucket', name: b.binding, bucket_name: b.bucket_name }))
  ], known = new Set(own.map(b => b.name));
  const kept = live.filter(b => !known.has(b.name)).map(b => b.type === 'plain_text' ? { type: 'secret_text', name: b.name, text: b.text } : { type: 'inherit', name: b.name, version_id: version });
  const all = [...own, ...kept], lost = SECRETS.filter(n => !all.some(b => b.name === n));
  if (lost.length) throw new Error('Not on the live version: ' + lost.join(', '));
  return all;
}
export function problems(config, live) {
  const plain = live.filter(b => b.type === 'plain_text' && !(b.name in config.vars)).map(b => b.name);
  return [...plain.map(n => n + ' is plain text on the Worker: store it again as a secret'), ...SECRETS.filter(n => !live.some(b => b.name === n)).map(n => n + ' is missing on the Worker')];
}

if (process.argv[1]?.endsWith('scripts/bindings.mjs')) {
  const { readFileSync } = await import('node:fs');
  const found = problems(readConfig(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')), JSON.parse(readFileSync(process.argv[2], 'utf8')).result.bindings);
  for (const f of found) console.log('::error::' + f);
  process.exit(found.length ? 1 : 0);
}
