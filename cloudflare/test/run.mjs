// node cloudflare/test/run.mjs — contract tests on a fresh local database built from the migrations.
import app from '../src/worker.mjs';
import { runContract } from './contract.mjs';
import { localD1, AUTH_SECRET } from './local.mjs';

console.log = () => {};
// The deployed Worker runs the two halves apart, so they must add up to the full run.
const run = async part => {
  const DB = localD1(), report = await runContract(app, { DB, AUTH_SECRET }, 'https://sprach.test', part);
  process.stdout.write(JSON.stringify({ part, ...report, d1: DB.calls }, null, 1) + '\n');
  return report;
};
const [all, one, two] = [await run(), await run(1), await run(2)];
process.exitCode = all.failed.length || one.failed.length || two.failed.length || one.total + two.total !== all.total ? 1 : 0;
