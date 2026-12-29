// Lists every file of the build with its SHA-256, and refuses to pack anything that looks like a credential.
// Usage: node pack.mjs <folder> <commit>
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SECRET = /eyJhbGciOi[\w-]{10,}\.|xkeysib-[0-9a-f]{20}|\bre_[A-Za-z0-9_]{20,}|GOCSPX-[\w-]{10}|-----BEGIN [A-Z ]*PRIVATE KEY-----\s*[A-Za-z0-9+/]{40}|AIza[\w-]{35}|gh[pousr]_\w{30}|sb_secret_\w{10}|0x4AAAAAA[\w-]{25,}/;
const [root, commit] = process.argv.slice(2), files = {};
for (const e of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!e.isFile()) continue;
  const full = join(e.parentPath, e.name), bytes = readFileSync(full);
  if (SECRET.test(bytes.toString('latin1'))) throw new Error('Possible credential in ' + full);
  files[full.slice(root.length + 1)] = createHash('sha256').update(bytes).digest('hex');
}
if (!files['worker/worker.js'] || !files['contract/remote.js'] || !files['assets/index.html']) throw new Error('Incomplete build: ' + Object.keys(files));
writeFileSync(join(root, 'manifest.json'), JSON.stringify({ commit, files }, null, 1) + '\n');
console.log(commit, Object.keys(files).length, 'files');
