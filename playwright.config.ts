import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { LEAD_TEST_ADMIN_TOKEN, LEAD_TEST_JOBS_TOKEN } from './tests/browser/test-settings';
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
process.env.STORM_E2E_DIRECTORY ??= path.join(process.cwd(), '.local', `e2e-leads-${randomUUID()}`);
export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    ...devices['Desktop Chrome'],
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (existsSync(chrome) ? chrome : undefined),
    },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 3100',
    url: 'http://127.0.0.1:3100',
    reuseExistingServer: false,
    env: {
      SITE_URL: 'http://127.0.0.1:3100',
      SITE_INDEXABLE: 'false',
      DATABASE_URL: '',
      VERCEL: '',
      LEAD_STORAGE_MODE: 'local',
      LEAD_LOCAL_DB_PATH: process.env.STORM_E2E_DIRECTORY,
      LEAD_ADMIN_TOKEN: LEAD_TEST_ADMIN_TOKEN,
      LEAD_JOBS_TOKEN: LEAD_TEST_JOBS_TOKEN,
      LEAD_RATE_LIMIT_SECRET: 'local-browser-test-rate-limit-only-2026',
      CRON_SECRET: '',
      LEAD_WEBHOOK_URL: '',
      LEAD_WEBHOOK_TOKEN: '',
      LEAD_NOTIFICATION_WEBHOOK_URL: '',
      LEAD_NOTIFICATION_WEBHOOK_TOKEN: '',
      ROOF_PROPERTY_PROVIDER_URL: 'https://roof-data.example.invalid/property',
      ROOF_PROPERTY_PROVIDER_TOKEN: '',
      ROOF_PROPERTY_PROVIDER_LICENSE_CONFIRMED: '',
      ROOF_FOOTPRINT_OVERPASS_URL: '',
      ROOF_ESTIMATE_PRICING_JSON: '',
      ROOF_PUBLIC_DATA_ENABLED: 'false',
      ROOF_MAP_PROVIDER: 'maplibre',
      GOOGLE_MAPS_BROWSER_API_KEY: '',
      GOOGLE_MAPS_LINKED_EDITOR_LICENSE_CONFIRMED: 'false',
    },
    timeout: 60_000,
  },
});
