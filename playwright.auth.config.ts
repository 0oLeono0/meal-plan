import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: '**/firebase-account.spec.ts',
  outputDir: '.tmp/auth-test-results',
  reporter: [['list'], ['junit', { outputFile: '.tmp/auth-playwright.xml' }]],
  use: { ...base.use, baseURL: 'http://127.0.0.1:4174' },
  webServer: [
    {
      command: 'npm exec --yes --package=firebase-tools@15.38.1 -- firebase emulators:start --only auth --project demo-mealplan --config firebase.auth-emulator.json --non-interactive',
      port: 9099,
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174',
      env: { VITE_MEALPLAN_AUTH_EMULATOR: 'true' },
      reuseExistingServer: false,
    },
  ],
});
