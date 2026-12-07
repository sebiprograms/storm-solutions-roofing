import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const server = Array.isArray(base.webServer) ? base.webServer[0] : base.webServer;
if (!server || !process.env.STORM_ADDRESS_E2E_DATABASE_URL)
  throw new Error(
    'Set STORM_ADDRESS_E2E_DATABASE_URL to a disposable local PostgreSQL database with the prepared address index.',
  );
const target = new URL(process.env.STORM_ADDRESS_E2E_DATABASE_URL);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname))
  throw new Error('Address browser checks require a local database.');
export default defineConfig({
  ...base,
  testMatch: 'address-autocomplete.spec.ts',
  projects: [
    { name: 'address-desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'address-phone-touch',
      use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' },
    },
    {
      name: 'address-safari',
      use: { ...devices['iPhone 13'], defaultBrowserType: 'webkit', launchOptions: {} },
    },
  ],
  webServer: {
    ...server,
    env: {
      ...server.env,
      DATABASE_URL: process.env.STORM_ADDRESS_E2E_DATABASE_URL,
      ADDRESS_AUTOCOMPLETE_ENABLED: 'true',
    },
  },
});
