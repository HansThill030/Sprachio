// The independent acceptance suite of 30/12/2026, brought over from the audit and kept strict: no expected failures.
//   npm run test:qa           the site on this machine (build first)
//   npm run test:qa:publico   the published test site, only reading: no login, nothing written, the human check untouched
import { defineConfig, devices } from 'playwright/test';

const publico = process.env.QA === 'publico', navegadores = (process.env.ENGINE || 'chromium').split(',');
const nomes = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' };
export default defineConfig({
  testDir: '.', testMatch: publico ? 'publico.spec.mjs' : ['aceitacao.spec.mjs', 'corridas.spec.mjs', 'marca.spec.mjs'],
  timeout: 180000, expect: { timeout: 15000 }, workers: 1, retries: 0, reporter: 'list', outputDir: '../../.local/qa',
  use: { actionTimeout: 20000, trace: 'retain-on-failure', serviceWorkers: 'allow', launchOptions: process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {} },
  projects: navegadores.map(n => ({ name: n, use: { ...devices[nomes[n]], viewport: { width: 1280, height: 800 } } }))
});
