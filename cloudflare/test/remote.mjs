// Temporary entry for the staging Worker: runs the contract inside workerd on the real D1, then is replaced by the app.
import app from '../src/worker.mjs';
import { runContract } from './contract.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!env.TEST_KEY || url.pathname !== '/' + env.TEST_KEY) return new Response('Provisioning', { status: 503 });
    return Response.json(await runContract(app, env, url.origin));
  }
};
