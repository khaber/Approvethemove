import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'line',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    // Locally this uses the Chrome already on the Mac; CI installs Chromium.
    channel: process.env.CI ? undefined : 'chrome',
  },
  webServer: { command: 'node tests/server.mjs', url: 'http://127.0.0.1:4173/', reuseExistingServer: false },
});
