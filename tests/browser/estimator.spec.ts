import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { EstimatorSnapshot, RoofProperty } from '../../src/lib/estimator-contract';
import { readLead } from './test-settings';

const quoteLabel = 'Instant free quote';
const origin = 'http://127.0.0.1:3100';

function customer() {
  return {
    name: 'Estimator Browser Homeowner',
    email: `estimator-${randomUUID()}@example.invalid`,
    phone: '7135550146',
    address: {
      line1: '123 Example Drive',
      city: 'Houston',
      state: 'TX',
      postalCode: '77001',
    },
    consent: true,
    website: '',
    startedAt: Date.now() - 3000,
    requestId: randomUUID(),
  };
}

async function openQuote(page: Page) {
  await page.getByRole('button', { name: quoteLabel, exact: true }).click();
  const dialog = page.locator('#roof-quote-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function fillCustomer(dialog: Locator, input: ReturnType<typeof customer>) {
  await dialog.getByLabel('Full name', { exact: true }).fill(input.name);
  await dialog.getByLabel('Email address', { exact: true }).fill(input.email);
  await dialog.getByLabel('Phone number', { exact: true }).fill(input.phone);
  await dialog.getByLabel('Property street address', { exact: true }).fill(input.address.line1);
  await dialog.getByLabel('City', { exact: true }).fill(input.address.city);
  await dialog.getByLabel('State', { exact: true }).fill(input.address.state);
  await dialog.getByLabel('ZIP code', { exact: true }).fill(input.address.postalCode);
  await dialog
    .getByRole('checkbox', { name: /I agree to be contacted about this request/ })
    .check();
}

test.beforeEach(async ({ context }) => {
  const key = randomUUID().replaceAll('-', '');
  await context.setExtraHTTPHeaders({
    'x-forwarded-for': `198.18.${parseInt(key.slice(0, 2), 16)}.${parseInt(key.slice(2, 4), 16)}`,
  });
});

test('the persistent quote tab stays available while scrolling across public pages', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const path of ['/', '/services', '/about', '/gallery', '/contact', '/privacy']) {
    await page.goto(path);
    const trigger = page.getByRole('button', { name: quoteLabel, exact: true });
    await expect(trigger).toBeVisible();
    const before = (await trigger.boundingBox())!;
    expect(before.x + before.width).toBeCloseTo(1440, 0);
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }),
    );
    await expect(trigger).toBeInViewport({ ratio: 1 });
    const after = (await trigger.boundingBox())!;
    expect(after.y).toBeCloseTo(before.y, 0);
  }
});

test('the quote drawer traps focus, restores the trigger and keeps measurement controls gated', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const trigger = page.getByRole('button', { name: quoteLabel, exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Get a free roof estimate', exact: true });
  await expect(dialog.getByLabel('Full name', { exact: true })).toBeVisible();
  await expect(trigger).toBeHidden();
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
  await expect(dialog.getByLabel('Roofing material', { exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel(/Roof pitch/)).toHaveCount(0);
  await expect(dialog.getByRole('img', { name: /Mapped building outline/ })).toHaveCount(0);
  await expect(dialog.getByRole('region', { name: 'Preliminary roofing estimate' })).toHaveCount(0);
  await expect(dialog.getByRole('link', { name: 'privacy policy', exact: true })).toHaveAttribute(
    'href',
    '/privacy',
  );
  const focusableCount = await dialog
    .locator('a[href], button, input:not([tabindex="-1"])')
    .count();
  for (let index = 0; index < focusableCount + 2; index++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  const accessibility = await new AxeBuilder({ page })
    .include('#roof-quote-dialog')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await dialog.getByLabel('Full name', { exact: true }).fill('Draft customer');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
  await trigger.click();
  await expect(dialog.getByLabel('Full name', { exact: true })).toHaveValue('Draft customer');
  await dialog.getByRole('button', { name: 'Close roofing estimator', exact: true }).click();
});

test.describe('phone quote controls', () => {
  test.use({ isMobile: true, hasTouch: true });

  for (const viewport of [
    { width: 320, height: 740 },
    { width: 390, height: 844 },
    { width: 667, height: 375 },
  ]) {
    test(`mobile keeps the instant side tab and bottom contact action at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto('/');
      const bar = page.getByRole('navigation', { name: 'Contact options', exact: true });
      await expect(bar).toHaveCount(1);
      await expect(bar).toBeVisible();
      await expect(
        bar.getByRole('link', { name: 'Call (713) 909-4794', exact: true }),
      ).toHaveAttribute('href', 'tel:+17139094794');
      const side = page.getByRole('button', { name: quoteLabel, exact: true });
      const bottom = bar.getByRole('button', { name: 'Get a free quote', exact: true });
      await expect(side).toHaveCount(1);
      await expect(side).toBeInViewport({ ratio: 1 });
      await expect(bottom).toBeInViewport({ ratio: 1 });
      const startingBounds = (await side.boundingBox())!;
      expect(startingBounds.width).toBeGreaterThanOrEqual(44);
      expect(startingBounds.height).toBeGreaterThanOrEqual(44);
      const barBounds = (await bar.boundingBox())!;
      expect(startingBounds.y + startingBounds.height).toBeLessThanOrEqual(barBounds.y);

      await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
      await expect(side).toBeInViewport({ ratio: 1 });
      expect((await side.boundingBox())!.y).toBeCloseTo(startingBounds.y, 0);

      for (const trigger of [side, bottom]) {
        await trigger.tap();
        const dialog = page.getByRole('dialog', { name: 'Get a free roof estimate', exact: true });
        await expect(dialog.getByLabel('Full name', { exact: true })).toBeVisible();
        await expect(side).toBeHidden();
        await expect(bar).toBeHidden();
        await expect
          .poll(async () => Math.abs((await dialog.boundingBox())?.x ?? Infinity))
          .toBeLessThan(0.5);
        expect((await dialog.boundingBox())!.width).toBeCloseTo(viewport.width, 1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          viewport.width,
        );
        await dialog.getByRole('button', { name: 'Close roofing estimator', exact: true }).tap();
        await expect(dialog).not.toBeVisible();
        await expect(side).toBeVisible();
        await expect(bar).toBeVisible();
        await expect(trigger).toBeFocused();
      }
    });
  }
});

test('invalid contact and property details remain editable without starting a lookup', async ({
  page,
}) => {
  await page.goto('/');
  let leadRequests = 0;
  let propertyRequests = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/estimator/leads') {
      leadRequests++;
    }
    if (new URL(request.url()).pathname === '/api/estimator/property') propertyRequests++;
  });
  const dialog = await openQuote(page);
  await expect(dialog.getByLabel('Full name', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Get my free estimate', exact: true }).click();
  await expect(dialog.getByLabel('Full name', { exact: true })).toBeFocused();
  const input = customer();
  await fillCustomer(dialog, input);
  await dialog.getByLabel('Phone number', { exact: true }).fill('not a phone');
  await dialog.getByLabel('Property street address', { exact: true }).fill('No building number');
  await dialog.getByLabel('State', { exact: true }).fill('ZZ');
  await dialog.getByRole('button', { name: 'Get my free estimate', exact: true }).click();
  await expect(dialog.getByLabel('Phone number', { exact: true })).toBeFocused();
  await expect(dialog.getByLabel('Phone number', { exact: true })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(dialog.getByLabel('Property street address', { exact: true })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(dialog.getByLabel('State', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByLabel('Full name', { exact: true })).toHaveValue(input.name);
  await expect(dialog.getByLabel('Email address', { exact: true })).toHaveValue(input.email);
  await expect(dialog.getByLabel('Phone number', { exact: true })).toHaveValue('not a phone');
  await expect(dialog.getByLabel('Property street address', { exact: true })).toHaveValue(
    'No building number',
  );
  await expect(dialog.getByLabel('Roofing material', { exact: true })).toHaveCount(0);
  expect(leadRequests).toBe(0);
  expect(propertyRequests).toBe(0);
});

test('a real lead is durable before lookup and resumes after closing without duplicate capture', async ({
  page,
}) => {
  const input = customer();
  let releaseProperty!: () => void;
  const propertyGate = new Promise<void>((resolve) => {
    releaseProperty = resolve;
  });
  let propertyReached!: () => void;
  const propertyReachedGate = new Promise<void>((resolve) => {
    propertyReached = resolve;
  });
  await page.route('**/api/estimator/property', async (route) => {
    propertyReached();
    await propertyGate;
    await route.continue();
  });
  let leadRequests = 0;
  const customerUrls: string[] = [];
  page.on('request', (request) => {
    customerUrls.push(request.url());
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/estimator/leads') {
      leadRequests++;
    }
  });
  await page.goto('/?utm_source=estimator-browser&utm_campaign=roof-leads');
  await page
    .getByRole('navigation', { name: 'Main navigation', exact: true })
    .getByRole('link', { name: 'About', exact: true })
    .click();
  await expect(page).toHaveURL('/about');
  const dialog = await openQuote(page);
  await fillCustomer(dialog, input);
  await page.waitForTimeout(2100);
  const leadResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/estimator/leads',
  );
  try {
    await dialog.getByRole('button', { name: 'Get my free estimate', exact: true }).click();
    const response = await leadResponse;
    expect(response.status()).toBe(201);
    const result = await response.json();
    expect(result.ok).toBe(true);
    expect(result.estimation.stage).toBe('lead_saved');
    expect(result.estimation.property).toBeNull();
    await propertyReachedGate;
    const leadId = result.estimation.leadId as string;
    expect(leadId).toMatch(/^[a-f\d-]{36}$/i);
    const saved = await readLead(page.request, leadId);
    expect(saved.id).toBe(leadId);
    expect(saved.name).toBe(input.name);
    expect(saved.email).toBe(input.email);
    expect(saved.phone).toBe(input.phone);
    expect(saved.addressParts).toEqual(input.address);
    expect(saved.source).toBe('instant_estimate');
    expect(saved.consent).toBe(true);
    expect(saved.submittedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(saved.attribution).toMatchObject({
      sourcePath: '/',
      utmSource: 'estimator-browser',
      utmCampaign: 'roof-leads',
    });
    expect(saved.property).toBeNull();
    expect(saved.estimatorStatus).toBe('in_progress');
    const cookie = (await page.context().cookies()).find((item) => item.name === 'ssr_estimation');
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('Strict');
    expect(cookie?.path).toBe('/api/estimator');
    expect(await page.evaluate(() => document.cookie)).not.toContain('ssr_estimation');
    await dialog.getByRole('button', { name: 'Close roofing estimator', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const closed = await readLead(page.request, leadId);
    expect(closed.estimatorStatus).toBe('in_progress');
    expect(closed.status).not.toBe('estimator_abandoned');
    const propertyResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/estimator/property',
    );
    releaseProperty();
    expect((await propertyResponse).status()).toBe(200);
    const reviewed = await readLead(page.request, leadId);
    expect(reviewed.id).toBe(leadId);
    expect(reviewed.estimatorStatus).toBe('manual_assessment');
    expect(reviewed.property?.status).toBe('manual_assessment');
    await page.reload();
    const resumed = await openQuote(page);
    await expect(
      resumed.getByRole('region', { name: 'Manual roof assessment', exact: true }),
    ).toBeVisible();
    await expect(
      resumed.getByText('123 Example Drive, Houston, TX 77001', { exact: true }),
    ).toBeVisible();
    await expect(resumed.getByLabel('Full name', { exact: true })).toHaveCount(0);
    await expect(resumed.getByLabel('Property street address', { exact: true })).toHaveCount(0);
    expect(leadRequests).toBe(1);
    for (const url of customerUrls) {
      expect(decodeURIComponent(url)).not.toContain(input.email);
      expect(decodeURIComponent(url)).not.toContain(input.name);
      expect(decodeURIComponent(url)).not.toContain(input.address.line1);
    }
    const browserStorage = await page.evaluate(() => ({
      local: { ...localStorage },
      session: { ...sessionStorage },
    }));
    expect(JSON.stringify(browserStorage)).not.toContain(input.email);
    expect(JSON.stringify(browserStorage)).not.toContain(input.address.line1);
  } finally {
    releaseProperty();
  }
});

test('server endpoints reject missing sessions, invalid leads and repeated lead creation safely', async ({
  request,
}) => {
  for (const endpoint of ['property', 'estimate', 'manual']) {
    const protectedResponse = await request.post(`/api/estimator/${endpoint}`, {
      headers: { Origin: origin, 'x-forwarded-for': `198.19.1.${endpoint.length}` },
      data:
        endpoint === 'estimate'
          ? { material: 'asphalt-shingles', pitchRise: 6, footprintConfirmed: true }
          : {},
    });
    expect(protectedResponse.status()).toBe(401);
    expect(await protectedResponse.json()).toMatchObject({ ok: false });
  }
  const unauthorizedAdmin = await request.get('/api/internal/leads/manage');
  expect(unauthorizedAdmin.status()).toBe(404);
  const input = customer();
  const invalid = await request.post('/api/estimator/leads', {
    headers: { Origin: origin, 'x-forwarded-for': '198.19.2.10' },
    data: { ...input, address: { ...input.address, postalCode: '' } },
  });
  expect(invalid.status()).toBe(400);
  const rejected = await invalid.json();
  expect(rejected).toMatchObject({
    ok: false,
    errors: { 'address.postalCode': expect.any(String) },
  });
  expect(JSON.stringify(rejected)).not.toContain(input.email);
  const first = await request.post('/api/estimator/leads', {
    headers: { Origin: origin, 'x-forwarded-for': '198.19.2.11' },
    data: input,
  });
  expect(first.status()).toBe(201);
  const firstBody = await first.json();
  const duplicate = await request.post('/api/estimator/leads', {
    headers: { Origin: origin, 'x-forwarded-for': '198.19.2.11' },
    data: input,
  });
  expect(duplicate.status()).toBe(201);
  const duplicateBody = await duplicate.json();
  expect(duplicateBody.estimation.leadId).toBe(firstBody.estimation.leadId);
  const saved = await readLead(request, firstBody.estimation.leadId);
  expect(saved.email).toBe(input.email);
  expect(saved.addressParts).toEqual(input.address);
});

test('a server-rejected save retains the contact form and never unlocks estimation', async ({
  page,
}) => {
  await page.route('**/api/estimator/leads', async (route) => {
    await route.continue({
      postData: JSON.stringify({ ...route.request().postDataJSON(), consent: false }),
    });
  });
  await page.goto('/');
  const dialog = await openQuote(page);
  const input = customer();
  await fillCustomer(dialog, input);
  await page.waitForTimeout(2100);
  const rejected = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/estimator/leads',
  );
  await dialog.getByRole('button', { name: 'Get my free estimate', exact: true }).click();
  expect((await rejected).status()).toBe(400);
  await expect(dialog.getByRole('alert')).toContainText('Please check the highlighted fields.');
  await expect(
    dialog.getByRole('checkbox', { name: /I agree to be contacted about this request/ }),
  ).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByLabel('Full name', { exact: true })).toHaveValue(input.name);
  await expect(dialog.getByLabel('Email address', { exact: true })).toHaveValue(input.email);
  await expect(dialog.getByLabel('Property street address', { exact: true })).toHaveValue(
    input.address.line1,
  );
  await expect(dialog.getByLabel('Roofing material', { exact: true })).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }),
  ).toHaveCount(0);
});

test('a mocked saved-session fixture covers footprint confirmation and completed estimate presentation', async ({
  page,
}) => {
  // This checks the UI contract only. Durable completion and deterministic calculations are tested
  // against the backend service; this fixture is not licensed property-data or CRM integration proof.
  const property: RoofProperty = {
    status: 'located',
    coordinates: { latitude: 29.75, longitude: -95.36 },
    footprintSqFt: 2200,
    footprint: [
      { latitude: 29.75, longitude: -95.36 },
      { latitude: 29.75, longitude: -95.35985 },
      { latitude: 29.75015, longitude: -95.35985 },
      { latitude: 29.75015, longitude: -95.36 },
      { latitude: 29.75, longitude: -95.36 },
    ],
    roofAreaSqFt: null,
    pitchRise: null,
    confidence: 'medium',
    source: 'Browser test fixture',
    sourceUrl: 'https://example.invalid/property-data',
    attribution: [{ label: 'Browser test fixture', url: 'https://example.invalid/property-data' }],
    assumptions: ['Browser-only property fixture.'],
    message: 'Confirm this building outline before continuing.',
    requiresConfirmation: true,
  };
  const located: EstimatorSnapshot = {
    leadId: randomUUID(),
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    address: '123 Example Drive, Houston, TX 77001',
    stage: 'property_located',
    property,
    estimate: null,
  };
  const completed: EstimatorSnapshot = {
    ...located,
    stage: 'completed',
    estimate: {
      status: 'completed',
      material: 'standing-seam-metal',
      footprintSqFt: 2200,
      roofAreaSqFt: 2460,
      pitchRise: 7,
      wastePercent: 10,
      priceLow: 18000,
      priceHigh: 24000,
      currency: 'USD',
      confidence: 'medium',
      assumptions: ['A 7/12 roof slope is an assumption and needs inspection.'],
      pricingVersion: 'browser-ui-fixture-only',
      message: 'Preliminary price range, subject to inspection.',
    },
  };
  await page.route('**/api/estimator/session', (route) =>
    route.fulfill({
      json: { ok: true, active: true, estimation: located },
    }),
  );
  let selection: unknown = null;
  await page.route('**/api/estimator/estimate', async (route) => {
    selection = route.request().postDataJSON();
    await route.fulfill({ json: { ok: true, active: true, estimation: completed } });
  });
  await page.goto('/');
  const dialog = await openQuote(page);
  await expect(dialog.getByLabel('Full name', { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('img', { name: /Mapped building outline/ })).toBeVisible();
  await expect(
    dialog.getByRole('link', { name: 'Browser test fixture', exact: true }),
  ).toHaveAttribute('href', 'https://example.invalid/property-data');
  const materialInput = dialog.getByLabel('Roofing material', { exact: true });
  const roofConfirmation = dialog.getByRole('checkbox');
  await roofConfirmation.check();
  await dialog.getByRole('radio', { name: 'Flat', exact: true }).check();
  await expect(roofConfirmation).not.toBeChecked();
  await expect(materialInput).toHaveValue('flat-roofing');
  await expect(materialInput.getByRole('option')).toHaveCount(1);
  await expect(
    materialInput.getByRole('option', { name: 'Flat roofing', exact: true }),
  ).toHaveCount(1);
  await roofConfirmation.check();
  await dialog.getByRole('radio', { name: 'Medium Suggested', exact: true }).check();
  await expect(roofConfirmation).not.toBeChecked();
  await expect(materialInput).toHaveValue('asphalt-shingles');
  await expect(materialInput.getByRole('option')).toHaveCount(2);
  await expect(
    materialInput.getByRole('option', { name: 'Flat roofing', exact: true }),
  ).toHaveCount(0);
  await dialog.getByLabel('Roofing material', { exact: true }).selectOption('standing-seam-metal');
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(dialog.getByRole('checkbox')).toBeFocused();
  expect(selection).toBeNull();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Your preliminary estimate', exact: true }),
  ).toBeVisible();
  expect(selection).toEqual({
    material: 'standing-seam-metal',
    slope: 'medium',
    structures: [
      { id: 'main-roof', name: 'Main Roof', footprint: property.footprint, slope: 'medium' },
    ],
    footprintConfirmed: true,
  });
  await expect(
    dialog.getByRole('region', { name: 'Preliminary roofing estimate', exact: true }),
  ).toContainText('$18,000 to $24,000');
  await expect(
    dialog.getByRole('region', { name: 'Preliminary roofing estimate', exact: true }),
  ).toContainText('No appointment has been scheduled.');
});

test('the aerial UI requires an explicit roof choice and submits edited multiple roofs with simple slopes', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(10_000);
  // Local UI fixture only: no customer or geospatial-provider calls are made by this test.
  const firstRing = [
    { latitude: 29.75, longitude: -95.36 },
    { latitude: 29.75, longitude: -95.35985 },
    { latitude: 29.75015, longitude: -95.35985 },
    { latitude: 29.75015, longitude: -95.36 },
    { latitude: 29.75, longitude: -95.36 },
  ];
  const secondRing = firstRing.map((point) => ({ ...point, longitude: point.longitude + 0.0004 }));
  const property: RoofProperty = {
    status: 'selection_required',
    coordinates: { latitude: 29.750075, longitude: -95.359925 },
    footprintSqFt: null,
    footprint: null,
    roofAreaSqFt: null,
    pitchRise: null,
    confidence: 'low',
    source: 'Browser geometry fixture',
    sourceUrl: 'https://example.invalid/footprints',
    attribution: [{ label: 'Browser geometry fixture', url: 'https://example.invalid/footprints' }],
    assumptions: ['Imagery and geometry are local browser fixtures only.'],
    message: 'Choose and confirm your roof outline.',
    requiresConfirmation: true,
    imagery: {
      id: 'browser-fixture',
      label: 'Local imagery fixture',
      tiles: ['https://example.invalid/roof-tile/{z}/{x}/{y}.png'],
      attribution: 'Local browser fixture',
      sourceUrl: 'https://example.invalid/imagery',
      maxNativeZoom: 19,
    },
    candidates: [firstRing, secondRing].map((footprint, index) => ({
      id: `candidate-${index + 1}`,
      coordinates: { latitude: 29.750075, longitude: -95.359925 + index * 0.0004 },
      footprint,
      footprintSqFt: 2200,
      sourceLabel: 'Local footprint fixture',
      sourceYear: 2018,
      sourceUrl: 'https://example.invalid/footprints',
    })),
  };
  const snapshot: EstimatorSnapshot = {
    leadId: randomUUID(),
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    address: '123 Example Drive, Houston, TX 77001',
    stage: 'property_located',
    property,
    estimate: null,
  };
  const image = await sharp({
    create: { width: 256, height: 256, channels: 3, background: '#737c64' },
  })
    .png()
    .toBuffer();
  await page.route('https://example.invalid/roof-tile/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: image }),
  );
  await page.route('**/api/estimator/session', (route) =>
    route.fulfill({ json: { ok: true, active: true, estimation: snapshot } }),
  );
  type RoofSelection = {
    material: string;
    structures: { name: string; footprint: typeof firstRing; slope: string; candidateId: string }[];
  };
  let selection: RoofSelection | null = null;
  await page.route('**/api/estimator/estimate', async (route) => {
    selection = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      json: { ok: false, message: 'Fixture captured the requested geometry.' },
    });
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const dialog = await openQuote(page);
  await expect(
    dialog.getByRole('region', { name: 'Aerial property map', exact: true }),
  ).toBeVisible();
  const confirmation = dialog.getByRole('checkbox', { name: /This outline matches/ });
  await expect(confirmation).toBeDisabled();
  await expect(dialog.getByText(/No building has been selected automatically/)).toBeVisible();
  await expect(dialog.getByRole('radio')).toHaveCount(4);
  await expect(dialog.getByRole('radio', { name: 'Medium Suggested', exact: true })).toBeChecked();
  await dialog.getByText('Choose a building from the list', { exact: true }).click();
  const buildingOne = dialog.getByRole('button', { name: 'Building 1', exact: true });
  await expect(buildingOne).toBeEnabled({ timeout: 15_000 });
  await buildingOne.click();
  await expect(confirmation).toBeEnabled();
  await expect(dialog.getByText('Main Roof', { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole('link', { name: 'Local footprint fixture (2018)', exact: true }),
  ).toHaveAttribute('href', 'https://example.invalid/footprints');
  await dialog.getByRole('radio', { name: 'Flat', exact: true }).check();
  await confirmation.check();
  await dialog.getByRole('button', { name: 'Adjust outline', exact: true }).click();
  await dialog.getByText('Adjust a corner with buttons', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Move corner right', exact: true }).click();
  await expect(confirmation).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Done adjusting', exact: true }).click();
  await dialog.getByRole('button', { name: '+ Add another roof', exact: true }).click();
  await dialog.getByText('Choose a building from the list', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Building 2', exact: true }).click();
  await expect(
    dialog.getByText('2 roofs selected. Confirm the outlines below.', { exact: true }),
  ).toBeVisible();
  await confirmation.check();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Fixture captured the requested geometry.');
  expect(selection).not.toBeNull();
  const payload = selection as RoofSelection | null;
  if (!payload) throw new Error('The fixture did not receive a roof selection.');
  expect(payload.structures).toHaveLength(2);
  expect(payload.structures[0]).toMatchObject({
    name: 'Main Roof',
    slope: 'flat',
    candidateId: 'candidate-1',
  });
  expect(payload.structures[0].footprint[0].longitude).toBeGreaterThan(firstRing[0].longitude);
  expect(payload.structures[0].footprint.at(-1)).toEqual(payload.structures[0].footprint[0]);
  expect(payload.structures[1]).toMatchObject({
    name: 'Roof 2',
    slope: 'medium',
    candidateId: 'candidate-2',
  });
  await expect(dialog.getByLabel('Full name', { exact: true })).toHaveCount(0);
  const results = await new AxeBuilder({ page }).include('#roof-quote-dialog').analyze();
  expect(results.violations).toEqual([]);
  await dialog.getByRole('button', { name: 'Adjust outline', exact: true }).click();
  await dialog.getByRole('button', { name: 'Reset outlines', exact: true }).click();
  await expect(confirmation).toBeDisabled();
  await dialog.getByRole('button', { name: 'Trace a roof', exact: true }).click();
  const canvas = dialog.locator('canvas.maplibregl-canvas');
  await canvas.evaluate((element) =>
    element.scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
  for (const [x, y] of [
    [100, 100],
    [240, 100],
    [240, 230],
    [100, 230],
    [100, 100],
  ]) {
    await canvas.click({ position: { x, y } });
  }
  await expect(
    dialog.getByText('Main Roof selected. Confirm the outlines below.', { exact: true }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Done adjusting', exact: true }).click();
  await confirmation.check();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Fixture captured the requested geometry.');
  const traced = selection as RoofSelection | null;
  if (!traced) throw new Error('The fixture did not receive a traced roof.');
  expect(traced.structures).toHaveLength(1);
  expect(traced.structures[0].footprint).toHaveLength(5);
  expect(traced.structures[0].candidateId).toBeUndefined();
  await canvas.scrollIntoViewIfNeeded();
  await dialog.screenshot({ path: testInfo.outputPath('aerial-picker-desktop-fixture.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await canvas.boundingBox())?.width).toBeLessThanOrEqual(346);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await canvas.scrollIntoViewIfNeeded();
  await dialog.screenshot({ path: testInfo.outputPath('aerial-picker-mobile-fixture.png') });
  await dialog.getByRole('button', { name: 'Adjust outline', exact: true }).click();
  await dialog.getByRole('button', { name: 'Trace a roof', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
});
