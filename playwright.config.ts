import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: { baseURL: 'http://anointe.localhost:1355', trace: 'retain-on-failure' },
  webServer: {
    command: 'portless anointe pnpm dev',
    url: 'http://anointe.localhost:1355',
    reuseExistingServer: true,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'] } },
  ],
});
