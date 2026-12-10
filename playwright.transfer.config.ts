import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: '**/account-transfer.spec.ts',
  outputDir: '.tmp/transfer-test-results',
  reporter: [['list'], ['junit', { outputFile: '.tmp/transfer-playwright.xml' }]],
  use: { ...base.use, baseURL: 'http://127.0.0.1:4175' },
  webServer: [
    {
      command: 'npm exec --yes --package=firebase-tools@15.38.1 -- firebase emulators:start --only auth,database --project demo-mealplan --config firebase.backup-emulator.json --non-interactive',
      port: 9000,
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
      url: 'http://127.0.0.1:4175',
      env: { VITE_MEALPLAN_AUTH_EMULATOR: 'true', VITE_MEALPLAN_BACKUP_EMULATOR: 'true' },
      reuseExistingServer: false,
    },
  ],
});
