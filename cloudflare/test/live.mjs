// The real site: refuses to build without the approved owner text, and then carries no test notice.
import assert from 'node:assert';
import { readFile } from 'node:fs/promises';
import { buildSite } from '../build.mjs';
const root = new URL('../../', import.meta.url), read = p => readFile(new URL(p, root)), none = 'cloudflare/web/responsavel.html';
await assert.rejects(buildSite(p => p === none ? Promise.reject(new Error('gone')) : read(p), true), /responsavel/);
const { files, headers } = await buildSite(async p => p === none ? Buffer.from('<p>Escola Inventada, contato@example.test</p>') : read(p), true);
const text = n => new TextDecoder().decode(files.get(n));
assert(text('datenschutz.html').includes('Escola Inventada') && text('datenschutz.html').includes('União Europeia'));
assert(!/noindex/.test(headers) && /Allow: \//.test(text('robots.txt')) && files.has('sitemap.xml'));
assert(/noindex/.test((await buildSite(read)).headers) && /Disallow: \//.test(new TextDecoder().decode((await buildSite(read)).files.get('robots.txt'))));
console.log('PASS real site build');
