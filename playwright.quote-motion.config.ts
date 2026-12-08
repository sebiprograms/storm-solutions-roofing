import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testMatch: 'quote-entrance.spec.ts',
  projects: [
    { name: 'quote-desktop', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'quote-iphone-safari',
      use: { ...devices['iPhone 13'], defaultBrowserType: 'webkit', launchOptions: {} },
    },
  ],
});
