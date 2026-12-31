// Creates one account without a password and prints a one-time link (72 h) for its owner to set one.
// This is also how the second administrator comes in: nobody can make one from inside the site. It is on the record there.
// node cloudflare/scripts/invite.mjs <e-mail> <student|teacher|admin> <name>  > cloudflare/.local/invite.sql   (SITE=https://... for another address)
// Then: wrangler d1 execute sprach-staging-db --remote --file cloudflare/.local/invite.sql
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const [email, role, ...rest] = process.argv.slice(2), name = rest.join(' ').trim();
if (!/^[^\s@'"<>]+@[^\s@'"<>]+\.[^\s@'"<>]+$/.test(email || '') || !['student', 'teacher', 'admin'].includes(role) || !name) {
  console.error('Usage: invite.mjs <e-mail> <student|teacher|admin> <name>');
  process.exit(1);
}
const q = s => "'" + s.replaceAll("'", "''") + "'", now = q(new Date().toISOString());
const id = randomUUID(), token = randomBytes(32).toString('hex'), hash = createHash('sha256').update(token).digest('hex');
console.log([
  `INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(${q(id)},${q(name)},${q(email.toLowerCase())},1,${now},${now});`,
  `INSERT INTO account(id,accountId,providerId,userId,createdAt,updatedAt) VALUES(${q(randomUUID())},${q(id)},'credential',${q(id)},${now},${now});`,
  `INSERT INTO perfis(user_id,nome,role,updated_at) VALUES(${q(id)},${q(name)},${q(role)},${now});`,
  `INSERT INTO audit_logs(id,action,target_user_id,metadata,created_at) VALUES(${q(randomUUID())},'ACCOUNT_SETUP',${q(id)},${q(JSON.stringify({ role }))},${now});`,
  `INSERT INTO verification(id,identifier,value,expiresAt,createdAt,updatedAt) VALUES(${q(hash)},${q('reset:' + id)},'',${q(new Date(Date.now() + 72 * 3600e3).toISOString())},${now},${now});`
].join('\n'));
console.error((process.env.SITE || 'https://sprach-cloudflare-staging.hanspro-030.workers.dev') + '/reset-password#token=' + token);
