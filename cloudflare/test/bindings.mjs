// node test/bindings.mjs   What the owner stored on the Worker survives a publication, and its value is never printed.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nextBindings, problems, readConfig, SECRETS } from '../scripts/bindings.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), config = readConfig(readFileSync(root + 'wrangler.jsonc', 'utf8')), PRIVATE = 'dono-inventado@example.test';
const secret = name => ({ type: 'secret_text', name }), resources = [{ type: 'ai', name: 'AI' }, { type: 'd1', name: 'DB', id: 'velho' }, { type: 'kv_namespace', name: 'CACHE' }, { type: 'r2_bucket', name: 'STORAGE' }, { type: 'plain_text', name: 'MAIL_FROM', text: 'velho@example.test' }];
const live = [...resources, ...SECRETS.filter(n => n !== 'ALERT_EMAIL').map(secret), { type: 'plain_text', name: 'ALERT_EMAIL', text: PRIVATE }]; // as the owner left it on 31/12
const next = nextBindings(config, live, 'v1'), by = n => next.filter(b => b.name === n);

assert.deepEqual(by('ALERT_EMAIL'), [{ type: 'secret_text', name: 'ALERT_EMAIL', text: PRIVATE }], 'stays, and becomes a secret');
assert.deepEqual(by('RESEND_API_KEY'), [{ type: 'inherit', name: 'RESEND_API_KEY', version_id: 'v1' }], 'from the live version, not the last one sent');
assert.equal(by('MAIL_FROM')[0].text, config.vars.MAIL_FROM); assert.equal(by('DB')[0].id, config.d1_databases[0].database_id);
assert.equal(new Set(next.map(b => b.name)).size, next.length); assert.ok(live.every(b => by(b.name).length === 1), 'nothing on the live version is lost');
const later = [...resources, ...SECRETS.map(secret)]; assert.deepEqual(nextBindings(config, later, 'v2').at(-1), { type: 'inherit', name: 'ALERT_EMAIL', version_id: 'v2' }); assert.deepEqual(problems(config, later), []);
assert.throws(() => nextBindings(config, live.filter(b => b.name !== 'ALERT_EMAIL'), 'v1'), /Not on the live version: ALERT_EMAIL/);

// By order of the owner: no model on the staging site, and no button for test warnings on the real one.
assert.equal(config.vars.AI_DAILY_NEURONS, '0'); assert.equal(config.vars.ALERT_TEST, 'yes'); assert.ok(!('ALERT_TEST' in config.env.producao.vars)); assert.equal(config.env.producao.vars.AI_DAILY_NEURONS, '0');

const file = join(mkdtempSync(join(tmpdir(), 'b-')), 's.json'), check = bindings => { writeFileSync(file, JSON.stringify({ result: { bindings } })); return spawnSync(process.execPath, [root + 'scripts/bindings.mjs', file], { encoding: 'utf8' }); };
const plain = check(live); assert.equal(plain.status, 1); assert.match(plain.stdout, /ALERT_EMAIL is plain text/); assert.ok(!(plain.stdout + plain.stderr).includes(PRIVATE), 'the value is never printed');
assert.match(check(resources).stdout, /ALERT_EMAIL is missing/); assert.equal(check(later).status, 0);

// No personal address in the repository: git answers 1 when there is none.
const found = spawnSync('git', ['grep', '-hIoE', '[A-Za-z0-9._%+-]+@(gmail|googlemail|outlook|hotmail|live|icloud|yahoo|gmx|web|proton|protonmail)\\.[a-z.]+', '--', '.', ':!package-lock.json'], { cwd: root, encoding: 'utf8' });
assert.deepEqual([found.status, found.stdout], [1, ''], 'a personal address in the repository');
console.log('what the owner stored on the Worker survives a publication: ok');
