import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { readLead } from './test-settings';

test.skip(
  !process.env.STORM_ADDRESS_E2E_DATABASE_URL,
  'Run with the dedicated local address-index configuration.',
);

test.beforeEach(async ({ context }) => {
  const key = randomUUID().replaceAll('-', '');
  await context.setExtraHTTPHeaders({
    'x-forwarded-for': `198.18.${parseInt(key.slice(0, 2), 16)}.${parseInt(key.slice(2, 4), 16)}`,
  });
});

test('validated local search handles omissions and typos, invalidates edits, and persists contact before lookup', async ({
  page,
  request,
  isMobile,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Instant free quote', exact: true }).click();
  const dialog = page.locator('#roof-quote-dialog');
  await dialog.getByLabel('Full name', { exact: true }).fill('Address Browser Fixture');
  await dialog
    .getByLabel('Email address', { exact: true })
    .fill(`address-${randomUUID()}@example.invalid`);
  await dialog.getByLabel('Phone number', { exact: true }).fill('7135550146');
  const input = dialog.getByRole('combobox', { name: 'Property street address' });
  const submit = dialog.getByRole('button', { name: 'Get my free estimate', exact: true });
  await expect(submit).toBeDisabled();
  await input.fill('21434 Wellsford Glen');
  const option = dialog.getByRole('option', { name: /21434 WELLSFORD GLEN DR, KATY, TX 77449/ });
  await expect(option).toBeVisible();
  if (isMobile) await option.tap();
  else {
    await input.press('ArrowDown');
    await input.press('Enter');
  }
  await expect(dialog.getByText('Selected address', { exact: true })).toBeVisible();
  await input.fill('21434 Welsford Glen');
  await expect(dialog.getByText('Selected address', { exact: true })).toHaveCount(0);
  await expect(submit).toBeDisabled();
  await expect(option).toBeVisible();
  if (isMobile) await option.tap();
  else await option.click();
  await dialog
    .getByRole('checkbox', { name: /I agree to be contacted about this request/ })
    .check();
  await expect(submit).toBeEnabled();
  const accessibility = await new AxeBuilder({ page })
    .include('#roof-quote-dialog')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  const response = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/estimator/leads' && r.request().method() === 'POST',
  );
  await submit.click();
  const result = await (await response).json();
  expect(result.ok).toBe(true);
  expect(result.estimation.property).toBeNull();
  const lead = await readLead(request, result.estimation.leadId);
  expect(lead.addressParts?.line1).toBe('21434 WELLSFORD GLEN DR');
  expect(lead.validatedAddress?.source.sourceOrdinal).toBe(461743);
  expect(lead.validatedAddress?.source.countyFips).toBe(48201);
  await expect(dialog.getByText(/We've received your information/)).toBeVisible();
});

test('Escape closes suggestions before the drawer and complete addresses are required by the server', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Instant free quote', exact: true }).click();
  const dialog = page.locator('#roof-quote-dialog');
  const input = dialog.getByRole('combobox', { name: 'Property street address' });
  await input.fill('21434 Wellsf');
  await expect(dialog.getByRole('listbox')).toBeVisible();
  await input.press('Escape');
  await expect(dialog.getByRole('listbox')).toBeHidden();
  await expect(dialog).toBeVisible();
  await input.press('Escape');
  await expect(dialog).not.toBeVisible();
  const result = await request.post('/api/estimator/leads', {
    headers: { origin: 'http://127.0.0.1:3100' },
    data: {
      name: 'Bypass Fixture',
      email: 'bypass@example.invalid',
      phone: '7135550146',
      address: { line1: '21434 Wellsford Glen Dr', city: 'Katy', state: 'TX', postalCode: '77449' },
      consent: true,
      website: '',
      startedAt: Date.now() - 3000,
      requestId: randomUUID(),
    },
  });
  expect(result.status()).toBe(400);
  expect((await result.json()).errors.addressSelectionId).toBeTruthy();
});
