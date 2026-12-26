// node cloudflare/test/run.mjs — contract tests on a fresh local database built from the migrations.
import app from '../src/worker.mjs';
import { runContract } from './contract.mjs';
import { localD1, AUTH_SECRET } from './local.mjs';

console.log = () => {};
const report = await runContract(app, { DB: localD1(), AUTH_SECRET }, 'https://sprach.test');
process.stdout.write(JSON.stringify(report, null, 1) + '\n');
process.exitCode = report.failed.length ? 1 : 0;
