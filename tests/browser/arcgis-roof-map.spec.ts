import { test, expect, type Locator, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type {
  EstimatorSnapshot,
  RoofProperty,
  RoofStructure,
} from '../../src/lib/estimator-contract';
import { readLead } from './test-settings';

// The real Esri plugin and MapLibre renderer consume network fixtures. These synthetic
// tiles verify integration and UI behavior; they are not imagery quality evidence.
const STYLE_URL =
  'https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery';
const FIXTURE_KEY = 'browser-fixture-only-not-a-real-arcgis-key';
const FIXTURE_CREDIT = 'Synthetic imagery integration fixture';
type Selection = { material: string; structures: RoofStructure[] };
type WorkerObservation = {
  sourceMapId: number;
  data: {
    source: string;
    data?: {
      features: { id: string; geometry: { coordinates: number[][][] } }[];
    };
  };
};
declare global {
  interface Window {
    __roofSourceObservations?: WorkerObservation[];
    __retainedRoofCanvas?: HTMLCanvasElement | null;
  }
}

function propertyFixture(): RoofProperty {
  const firstRing = [
    { latitude: 29.75, longitude: -95.36 },
    { latitude: 29.75, longitude: -95.35985 },
    { latitude: 29.75015, longitude: -95.35985 },
    { latitude: 29.75015, longitude: -95.36 },
    { latitude: 29.75, longitude: -95.36 },
  ];
  const secondRing = firstRing.map((point) => ({ ...point, longitude: point.longitude + 0.0004 }));
  return {
    status: 'selection_required',
    coordinates: { latitude: 29.750075, longitude: -95.359925 },
    footprintSqFt: null,
    footprint: null,
    roofAreaSqFt: null,
    pitchRise: null,
    confidence: 'medium',
    source: 'Independent browser footprint fixture',
    sourceUrl: 'https://example.invalid/independent-footprints',
    attribution: [
      { label: 'Independent browser footprint fixture', url: 'https://example.invalid/footprints' },
    ],
    assumptions: ['Independent geometry fixture, not a measurement from displayed imagery.'],
    message: 'Choose and confirm the correct existing roof outline.',
    requiresConfirmation: true,
    imagery: {
      id: 'permitted-browser-fixture',
      label: 'Permitted editing imagery fixture',
      tiles: ['https://example.invalid/permitted-editing/{z}/{x}/{y}.png'],
      attribution: 'Permitted editing imagery fixture',
      sourceUrl: 'https://example.invalid/editing-imagery',
      maxNativeZoom: 19,
    },
    candidates: [firstRing, secondRing].map((footprint, index) => ({
      id: `independent-candidate-${index + 1}`,
      coordinates: { latitude: 29.750075, longitude: -95.359925 + index * 0.0004 },
      footprint,
      footprintSqFt: 2200,
      sourceLabel: 'Independent browser footprint fixture',
      sourceUrl: 'https://example.invalid/independent-footprints',
    })),
  };
}

function savedFixture(property = propertyFixture()): EstimatorSnapshot {
  return {
    leadId: randomUUID(),
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    address: '123 Example Drive, Houston, TX 77001',
    stage: 'property_located',
    property,
    estimate: null,
  };
}

async function mockImagery(
  page: Page,
  options: { styleFailure?: 'blocked' | 'authorization' | 'quota' } = {},
) {
  let styleRequests = 0;
  const tileUrls: string[] = [];
  let rejectTiles = false;
  const image = await sharp({
    create: { width: 256, height: 256, channels: 3, background: '#737c64' },
  })
    .png()
    .toBuffer();
  await page.route(`${STYLE_URL}?**`, async (route) => {
    styleRequests++;
    if (options.styleFailure === 'blocked') return route.abort('failed');
    if (options.styleFailure)
      return route.fulfill({
        status: options.styleFailure === 'quota' ? 429 : 403,
        json: {
          error: {
            code: options.styleFailure === 'quota' ? 429 : 403,
            message: 'Synthetic service rejection.',
          },
        },
      });
    return route.fulfill({
      json: {
        version: 8,
        name: 'Synthetic ArcGIS imagery integration fixture',
        sources: {
          imagery: {
            type: 'raster',
            tiles: ['https://example.invalid/arcgis-imagery/{z}/{x}/{y}.png'],
            tileSize: 256,
            minzoom: 0,
            maxzoom: 20,
            attribution: FIXTURE_CREDIT,
          },
        },
        layers: [{ id: 'imagery', type: 'raster', source: 'imagery' }],
      },
    });
  });
  await page.route('https://example.invalid/arcgis-imagery/**', async (route) => {
    tileUrls.push(route.request().url());
    return rejectTiles
      ? route.fulfill({ status: 403, body: 'Synthetic tile authorization failure.' })
      : route.fulfill({ contentType: 'image/png', body: image });
  });
  await page.route('https://example.invalid/permitted-editing/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: image }),
  );
  return {
    styleRequests: () => styleRequests,
    tileUrls,
    rejectTiles: () => {
      rejectTiles = true;
    },
  };
}

async function mockConfiguration(page: Page, enabled = true) {
  let requests = 0;
  await page.route('**/api/estimator/map-config', (route) => {
    requests++;
    return route.fulfill({
      json: {
        ok: true,
        configuration: enabled
          ? { provider: 'arcgis', arcgisApiKey: FIXTURE_KEY, measurementSwitchAllowed: true }
          : { provider: 'maplibre', measurementSwitchAllowed: false },
      },
    });
  });
  return () => requests;
}

async function mockSavedSession(page: Page, snapshot = savedFixture()) {
  await page.route('**/api/estimator/session', (route) =>
    route.fulfill({ json: { ok: true, active: true, estimation: snapshot } }),
  );
  return snapshot;
}

async function openQuote(page: Page) {
  await page.getByRole('button', { name: 'Instant free quote', exact: true }).click();
  const dialog = page.locator('#roof-quote-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

function satelliteMap(dialog: Locator) {
  return dialog.getByRole('region', { name: 'ArcGIS satellite property map', exact: true });
}

async function chooseFirstOutline(dialog: Locator) {
  await expect(satelliteMap(dialog).locator('canvas.maplibregl-canvas')).toBeVisible();
  await dialog.getByText('Choose a building from the list', { exact: true }).click();
  const first = dialog.getByRole('button', { name: 'Building 1', exact: true });
  await expect(first).toBeEnabled({ timeout: 20_000 });
  await first.click();
  await expect(dialog.getByRole('checkbox', { name: /This outline matches/ })).toBeEnabled();
}

async function retainCanvas(page: Page, dialog: Locator) {
  await satelliteMap(dialog)
    .locator('canvas')
    .evaluate((canvas) => {
      window.__retainedRoofCanvas = canvas as HTMLCanvasElement;
    });
  return () =>
    page.evaluate(
      () =>
        window.__retainedRoofCanvas ===
          document.querySelector('[aria-label="ArcGIS satellite property map"] canvas') &&
        window.__retainedRoofCanvas?.isConnected,
    );
}

async function captureSelection(page: Page) {
  const captured: Selection[] = [];
  await page.route('**/api/estimator/estimate', async (route) => {
    captured.push(route.request().postDataJSON());
    await route.fulfill({
      status: 400,
      json: { ok: false, message: 'Independent geometry fixture captured.' },
    });
  });
  return captured;
}

async function submitSelection(dialog: Locator) {
  await dialog.getByRole('checkbox', { name: /This outline matches/ }).check();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Independent geometry fixture captured.');
}

async function selectRenderedPolygon(page: Page, touch: boolean) {
  const property = propertyFixture();
  property.candidates = [property.candidates![0]];
  await mockSavedSession(page, savedFixture(property));
  await mockConfiguration(page);
  await mockImagery(page);
  const captured = await captureSelection(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  const canvas = satelliteMap(dialog).locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(dialog.getByText('Loading satellite imagery…', { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('checkbox', { name: /This outline matches/ })).toBeDisabled();
  const position = await canvas.evaluate((element) => ({
    x: element.clientWidth / 2,
    y: element.clientHeight / 2 - 16,
  }));
  // A single known public footprint is centered by the real camera. Interact with
  // the rendered polygon rather than the alternative building-list controls.
  await expect(async () => {
    if (touch) await canvas.tap({ position });
    else await canvas.click({ position });
    await expect(
      dialog.getByText('Main Roof selected. Confirm the outlines below.', { exact: true }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(dialog.getByRole('checkbox', { name: /This outline matches/ })).toBeEnabled();
  await submitSelection(dialog);
  expect(captured[0].structures).toHaveLength(1);
  expect(captured[0].structures[0].candidateId).toBe(property.candidates[0].id);
  expect(captured[0].structures[0].footprint).toEqual(property.candidates[0].footprint);
}

async function closeAboveScrolledMap(page: Page, provider: 'arcgis' | 'naip', touch: boolean) {
  await mockSavedSession(page);
  await mockConfiguration(page, provider === 'arcgis');
  await mockImagery(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  const map =
    provider === 'arcgis'
      ? satelliteMap(dialog)
      : dialog.getByRole('region', { name: 'Aerial property map', exact: true });
  await expect(map.locator('canvas')).toBeVisible();
  if (provider === 'arcgis') {
    await expect(dialog.getByText('Loading satellite imagery…', { exact: true })).toHaveCount(0);
  } else {
    await expect(dialog.getByRole('button', { name: 'Adjust outline', exact: true })).toBeEnabled();
  }
  const control =
    provider === 'arcgis'
      ? map.getByRole('button', { name: 'Zoom in', exact: true })
      : dialog.locator('[aria-label="Map controls"]').getByRole('button', {
          name: 'Zoom in',
          exact: true,
        });
  await control.evaluate((button) => {
    const drawer = button.closest('dialog')!;
    const close = drawer.querySelector('[aria-label="Close roofing estimator"]')!;
    const controlBox = button.getBoundingClientRect();
    const closeBox = close.getBoundingClientRect();
    drawer.scrollTop += controlBox.y + controlBox.height / 2 - (closeBox.y + closeBox.height / 2);
  });
  const close = dialog.getByRole('button', { name: 'Close roofing estimator', exact: true });
  const closeBox = (await close.boundingBox())!;
  const controlBox = (await control.boundingBox())!;
  const point = { x: closeBox.x + closeBox.width / 2, y: closeBox.y + closeBox.height / 2 };
  // Both controls occupy this screen point after scrolling. The sticky header must
  // receive the interaction even though MapLibre's controls have their own z-index.
  expect(point.x).toBeGreaterThanOrEqual(controlBox.x);
  expect(point.x).toBeLessThanOrEqual(controlBox.x + controlBox.width);
  expect(point.y).toBeGreaterThanOrEqual(controlBox.y);
  expect(point.y).toBeLessThanOrEqual(controlBox.y + controlBox.height);
  expect(
    await close.evaluate((button) => {
      const bounds = button.getBoundingClientRect();
      return button.contains(
        document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2),
      );
    }),
  ).toBe(true);
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await expect(dialog).not.toBeVisible();
}

test.beforeEach(async ({ page, context }) => {
  const key = randomUUID().replaceAll('-', '');
  await context.setExtraHTTPHeaders({
    'x-forwarded-for': `198.18.${parseInt(key.slice(0, 2), 16)}.${parseInt(key.slice(2, 4), 16)}`,
  });
  // Observe real MapLibre worker inputs without replacing the SDK, renderer, geometry,
  // responses or worker behavior. Only independent footprint source messages are copied.
  await page.addInitScript(() => {
    window.__roofSourceObservations = [];
    const original = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (
      ...args: [message: unknown, options?: Transferable[] | StructuredSerializeOptions]
    ) {
      const message = args[0] as { type?: string; data?: { source?: string } };
      if (
        message?.type === 'LD' &&
        ['roof-candidates', 'roof-selected'].includes(message.data?.source || '')
      )
        window.__roofSourceObservations!.push(JSON.parse(JSON.stringify(message)));
      return Reflect.apply(original, this, args);
    };
  });
});

test('ArcGIS loads only after durable contact capture, uses official authenticated style and visible attribution', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const imagery = await mockImagery(page);
  const configRequests = await mockConfiguration(page);
  const providerUrls: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('arcgis.com') || request.url().includes('/arcgis-imagery/'))
      providerUrls.push(request.url());
  });
  let savedLeadId: string | null = null;
  let releaseProperty!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseProperty = resolve;
  });
  await page.route('**/api/estimator/property', async (route) => {
    await gate;
    if (!savedLeadId) throw new Error('Property lookup was released before durable lead capture.');
    await route.fulfill({
      json: { ok: true, active: true, estimation: { ...savedFixture(), leadId: savedLeadId } },
    });
  });
  await page.goto('/');
  expect(imagery.styleRequests()).toBe(0);
  expect(configRequests()).toBe(0);
  const dialog = await openQuote(page);
  const input = {
    name: 'ArcGIS Map Browser Fixture',
    email: `arcgis-map-${randomUUID()}@example.invalid`,
    phone: '7135550147',
  };
  await dialog.getByLabel('Full name', { exact: true }).fill(input.name);
  await dialog.getByLabel('Email address', { exact: true }).fill(input.email);
  await dialog.getByLabel('Phone number', { exact: true }).fill(input.phone);
  await dialog.getByLabel('Property street address', { exact: true }).fill('123 Example Drive');
  await dialog.getByLabel('City', { exact: true }).fill('Houston');
  await dialog.getByLabel('State', { exact: true }).fill('TX');
  await dialog.getByLabel('ZIP code', { exact: true }).fill('77001');
  await dialog
    .getByRole('checkbox', { name: /I agree to be contacted about this request/ })
    .check();
  expect(imagery.styleRequests()).toBe(0);
  expect(configRequests()).toBe(0);
  await page.waitForTimeout(2100);
  const accepted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/estimator/leads' &&
      response.request().method() === 'POST',
  );
  try {
    await dialog.getByRole('button', { name: 'Get my free estimate', exact: true }).click();
    const response = await accepted;
    expect(response.status()).toBe(201);
    savedLeadId = (await response.json()).estimation.leadId;
    const stored = await readLead(page.request, savedLeadId!);
    expect(stored.name).toBe(input.name);
    expect(stored.email).toBe(input.email);
    expect(stored.estimate).toBeNull();
    expect(imagery.styleRequests()).toBe(0);
  } finally {
    releaseProperty();
  }
  await chooseFirstOutline(dialog);
  expect(imagery.styleRequests()).toBe(1);
  expect(imagery.tileUrls.length).toBeGreaterThan(0);
  expect(
    imagery.tileUrls.every((url) => new URL(url).searchParams.get('token') === FIXTURE_KEY),
  ).toBe(true);
  for (const detail of [
    input.name,
    input.email,
    input.phone,
    encodeURIComponent(input.name),
    encodeURIComponent(input.email),
  ])
    expect(providerUrls.join(' ')).not.toContain(detail);
  const map = satelliteMap(dialog);
  const credit = map.locator('.maplibregl-ctrl-attrib');
  await expect(credit).toContainText('Powered by Esri');
  await expect(credit).toContainText(FIXTURE_CREDIT);
  await expect(credit.getByRole('link', { name: 'Esri', exact: true })).toHaveAttribute(
    'href',
    'https://www.esri.com/',
  );
  await expect(credit).toBeVisible();
  expect(await credit.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  const address = dialog.getByText('123 Example Drive, Houston, TX 77001', { exact: true }).first();
  expect((await address.boundingBox())!.y).toBeLessThan((await map.boundingBox())!.y);
  await expect(dialog.getByRole('radio')).toHaveCount(4);
});

test('ArcGIS renders exact independent green outlines and submits them without tracing or vertex editing', async ({
  page,
}) => {
  const snapshot = await mockSavedSession(page);
  await mockConfiguration(page);
  const imagery = await mockImagery(page);
  const captured = await captureSelection(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  await expect(dialog.getByRole('checkbox', { name: /This outline matches/ })).toBeDisabled();
  await chooseFirstOutline(dialog);
  await expect(
    satelliteMap(dialog).getByRole('button', { name: 'Zoom in', exact: true }),
  ).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Trace a roof', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Adjust outline', exact: true })).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Adjust outline in measurement view', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__roofSourceObservations?.filter(
            (event) => event.data.source === 'roof-selected' && event.data.data?.features.length,
          ).length || 0,
      ),
    )
    .toBeGreaterThan(0);
  const sources = await page.evaluate(() => window.__roofSourceObservations!);
  const initial = sources.find(
    (event) => event.data.source === 'roof-candidates' && event.data.data?.features.length === 2,
  )!;
  expect(initial.data.data!.features[0].geometry.coordinates[0]).toEqual(
    snapshot.property!.candidates![0].footprint.map((point) => [point.longitude, point.latitude]),
  );
  const selected = sources.findLast(
    (event) => event.data.source === 'roof-selected' && event.data.data?.features.length === 1,
  )!;
  expect(selected.data.data!.features[0].geometry.coordinates[0]).toEqual(
    initial.data.data!.features[0].geometry.coordinates[0],
  );
  await submitSelection(dialog);
  expect(captured[0].structures[0].candidateId).toBe('independent-candidate-1');
  expect(captured[0].structures[0].footprint).toEqual(snapshot.property!.candidates![0].footprint);
  expect(imagery.tileUrls.length).toBeGreaterThan(0);
  expect(
    imagery.tileUrls.every((url) => {
      const level = new URL(url).pathname.match(/\/arcgis-imagery\/(\d+)\//)?.[1];
      return level !== undefined && Number(level) <= 19;
    }),
  ).toBe(true);
});

test('desktop canvas click selects the rendered green public polygon through native hit testing', async ({
  page,
}) => {
  await selectRenderedPolygon(page, false);
});

for (const provider of ['arcgis', 'naip'] as const) {
  test(`desktop close button stays above ${provider} controls scrolled under the sticky header`, async ({
    page,
  }) => {
    await closeAboveScrolledMap(page, provider, false);
  });
}

test('slope, material, results and reopening retain one ArcGIS map; reload resumes the saved result', async ({
  page,
}) => {
  let snapshot = savedFixture();
  await page.route('**/api/estimator/session', (route) =>
    route.fulfill({ json: { ok: true, active: true, estimation: snapshot } }),
  );
  await mockConfiguration(page);
  const imagery = await mockImagery(page);
  await page.route('**/api/estimator/estimate', async (route) => {
    const selection: Selection = route.request().postDataJSON();
    snapshot = {
      ...snapshot,
      stage: 'completed',
      property: { ...snapshot.property!, status: 'located', structures: selection.structures },
      estimate: {
        status: 'completed',
        material: selection.material as 'standing-seam-metal',
        footprintSqFt: 2200,
        roofAreaSqFt: 2860,
        pitchRise: 10,
        wastePercent: 0,
        priceLow: 25000,
        priceHigh: 49000,
        currency: 'USD',
        confidence: 'medium',
        assumptions: ['Browser result fixture, not an actual quote.'],
        pricingVersion: 'browser-fixture-only',
        message: 'Preliminary browser result fixture.',
      },
    };
    await route.fulfill({ json: { ok: true, active: true, estimation: snapshot } });
  });
  await page.goto('/');
  const dialog = await openQuote(page);
  await chooseFirstOutline(dialog);
  const sameCanvas = await retainCanvas(page, dialog);
  await dialog.getByRole('radio', { name: 'Steep', exact: true }).check();
  await dialog.getByLabel('Roofing material', { exact: true }).selectOption('standing-seam-metal');
  expect(await sameCanvas()).toBe(true);
  await dialog.getByRole('checkbox', { name: /This outline matches/ }).check();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(
    dialog.getByRole('region', { name: 'Preliminary roofing estimate', exact: true }),
  ).toBeVisible();
  expect(await sameCanvas()).toBe(true);
  await dialog.getByRole('button', { name: 'Close roofing estimator', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await openQuote(page);
  await expect(
    dialog.getByRole('region', { name: 'Preliminary roofing estimate', exact: true }),
  ).toBeVisible();
  expect(await sameCanvas()).toBe(true);
  expect(imagery.styleRequests()).toBe(1);
  await page.reload();
  const resumed = await openQuote(page);
  await expect(
    resumed.getByRole('region', { name: 'Preliminary roofing estimate', exact: true }),
  ).toBeVisible();
  await expect(satelliteMap(resumed).locator('canvas')).toBeVisible();
  await expect(resumed.getByLabel('Full name', { exact: true })).toHaveCount(0);
  expect(snapshot.property!.structures![0]).toMatchObject({
    candidateId: 'independent-candidate-1',
    slope: 'steep',
  });
  await expect.poll(imagery.styleRequests).toBe(2);
});

test.describe('touchscreen phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  test('phone canvas tap selects the rendered green public polygon through native hit testing', async ({
    page,
  }) => {
    await selectRenderedPolygon(page, true);
  });
  for (const provider of ['arcgis', 'naip'] as const) {
    test(`phone close button stays above ${provider} controls scrolled under the sticky header`, async ({
      page,
    }) => {
      await closeAboveScrolledMap(page, provider, true);
    });
  }
  test('mobile measurement view edits permitted imagery and returns with geometry and slope intact', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const snapshot = await mockSavedSession(page);
    await mockConfiguration(page);
    const imagery = await mockImagery(page);
    const captured = await captureSelection(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const dialog = await openQuote(page);
    await chooseFirstOutline(dialog);
    const rasterCanvas = satelliteMap(dialog).locator('canvas');
    expect(
      await rasterCanvas.evaluate(
        (element) =>
          element instanceof HTMLCanvasElement &&
          element.width >= element.clientWidth * window.devicePixelRatio,
      ),
    ).toBe(true);
    const sameCanvas = await retainCanvas(page, dialog);
    await dialog.getByRole('radio', { name: 'Steep', exact: true }).check();
    await dialog
      .getByLabel('Roofing material', { exact: true })
      .selectOption('standing-seam-metal');
    await expect(satelliteMap(dialog).locator('.maplibregl-ctrl-attrib')).toContainText(
      FIXTURE_CREDIT,
    );
    await dialog
      .getByRole('button', { name: 'Adjust outline in measurement view', exact: true })
      .click();
    await expect(satelliteMap(dialog)).not.toBeVisible();
    const editor = dialog.getByRole('region', { name: 'Aerial property map', exact: true });
    await expect(editor.locator('canvas')).toBeVisible();
    const adjust = dialog.getByRole('button', { name: 'Adjust outline', exact: true });
    await expect(adjust).toBeEnabled({ timeout: 15_000 });
    await adjust.click();
    await dialog.getByText('Adjust a corner with buttons', { exact: true }).click();
    await dialog.getByRole('button', { name: 'Move corner right', exact: true }).click();
    await dialog.getByRole('button', { name: 'Done adjusting', exact: true }).click();
    await dialog.getByRole('button', { name: 'Back to satellite view', exact: true }).click();
    await expect(satelliteMap(dialog)).toBeVisible();
    await expect(editor).toHaveCount(0);
    await expect(dialog.getByRole('radio', { name: 'Steep', exact: true })).toBeChecked();
    await expect(dialog.getByLabel('Roofing material', { exact: true })).toHaveValue(
      'standing-seam-metal',
    );
    expect(await sameCanvas()).toBe(true);
    expect(imagery.styleRequests()).toBe(1);
    await submitSelection(dialog);
    expect(captured[0].structures[0].slope).toBe('steep');
    expect(captured[0].structures[0].footprint[0].longitude).toBeGreaterThan(
      snapshot.property!.candidates![0].footprint[0].longitude,
    );
    expect(captured[0].structures[0].footprint.at(-1)).toEqual(
      captured[0].structures[0].footprint[0],
    );
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
  });
});

test('missing ArcGIS key configuration retains the permitted imagery editor without requesting Esri', async ({
  page,
}) => {
  await mockSavedSession(page);
  await mockConfiguration(page, false);
  const imagery = await mockImagery(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  await expect(
    dialog.getByRole('region', { name: 'Aerial property map', exact: true }),
  ).toBeVisible();
  const adjust = dialog.getByRole('button', { name: 'Adjust outline', exact: true });
  await expect(adjust).toBeEnabled({ timeout: 15_000 });
  await adjust.click();
  await expect(dialog.getByRole('button', { name: 'Trace a roof', exact: true })).toHaveCount(1);
  expect(imagery.styleRequests()).toBe(0);
  expect(imagery.tileUrls).toHaveLength(0);
});

test('permitted imagery tile failure loads its legacy fallback at 512 pixels and retains selected geometry', async ({
  page,
}) => {
  const property = propertyFixture();
  property.structures = [
    {
      id: 'saved-main-roof',
      name: 'Main Roof',
      candidateId: property.candidates![0].id,
      footprint: property.candidates![0].footprint,
      slope: 'steep',
    },
  ];
  property.imagery = {
    ...property.imagery!,
    tileSize: 512,
    fallback: {
      id: 'legacy-permitted-fixture',
      label: 'Legacy permitted aerial fixture',
      tiles: ['https://example.invalid/legacy-permitted/{z}/{x}/{y}.png'],
      attribution: 'Legacy permitted aerial fixture',
      sourceUrl: 'https://example.invalid/legacy-permitted',
      maxNativeZoom: 19,
      tileSize: 512,
    },
  };
  await mockSavedSession(page, savedFixture(property));
  await mockConfiguration(page, false);
  const imagery = await mockImagery(page);
  let failedPrimary = 0;
  let legacyRequests = 0;
  const legacyTile = await sharp({
    create: { width: 512, height: 512, channels: 3, background: '#66755f' },
  })
    .png()
    .toBuffer();
  await page.route('https://example.invalid/permitted-editing/**', async (route) => {
    failedPrimary++;
    await route.abort('failed');
  });
  await page.route('https://example.invalid/legacy-permitted/**', async (route) => {
    legacyRequests++;
    await route.fulfill({ contentType: 'image/png', body: legacyTile });
  });
  const captured = await captureSelection(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  await expect(
    dialog.getByRole('region', { name: 'Aerial property map', exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Adjust outline', exact: true })).toBeEnabled({
    timeout: 20_000,
  });
  await expect(dialog.getByRole('radio', { name: 'Steep', exact: true })).toBeChecked();
  await expect(
    dialog.getByRole('link', { name: 'Legacy permitted aerial fixture', exact: true }),
  ).toBeVisible();
  expect(failedPrimary).toBeGreaterThan(0);
  expect(legacyRequests).toBeGreaterThan(0);
  expect(imagery.styleRequests()).toBe(0);
  await submitSelection(dialog);
  expect(captured[0].structures[0]).toEqual(property.structures[0]);
});

for (const reason of ['blocked', 'authorization', 'quota'] as const) {
  test(`ArcGIS ${reason} rejection before map creation falls back without losing the captured lead`, async ({
    page,
  }) => {
    await mockSavedSession(page);
    await mockConfiguration(page);
    const imagery = await mockImagery(page, { styleFailure: reason });
    let leadRequests = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/estimator/leads') leadRequests++;
    });
    await page.goto('/');
    const dialog = await openQuote(page);
    await expect(
      dialog.getByRole('region', { name: 'Aerial property map', exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByRole('button', { name: 'Adjust outline', exact: true })).toBeEnabled({
      timeout: 15_000,
    });
    await expect(dialog.getByLabel('Full name', { exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('radio')).toHaveCount(4);
    expect(imagery.styleRequests()).toBe(1);
    expect(imagery.tileUrls).toHaveLength(0);
    expect(leadRequests).toBe(0);
  });
}

test('an ArcGIS tile authorization failure after selection falls back with exact geometry and slope', async ({
  page,
}) => {
  const snapshot = await mockSavedSession(page);
  await mockConfiguration(page);
  const imagery = await mockImagery(page);
  const captured = await captureSelection(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  await chooseFirstOutline(dialog);
  await dialog.getByRole('radio', { name: 'Steep', exact: true }).check();
  imagery.rejectTiles();
  const canvas = satelliteMap(dialog).locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const bounds = (await canvas.boundingBox())!;
  // The source cap can reuse cached tiles when zooming. Panning requests new native tiles.
  await page.mouse.move(bounds.x + bounds.width * 0.15, bounds.y + bounds.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.85, bounds.y + bounds.height * 0.5, {
    steps: 10,
  });
  await page.mouse.up();
  await expect(
    dialog.getByRole('region', { name: 'Aerial property map', exact: true }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByText(/Satellite imagery is unavailable/i).first()).toBeVisible();
  await expect(dialog.getByLabel('Full name', { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('radio', { name: 'Steep', exact: true })).toBeChecked();
  await expect(dialog.getByRole('button', { name: 'Adjust outline', exact: true })).toBeEnabled({
    timeout: 15_000,
  });
  await submitSelection(dialog);
  expect(captured[0].structures[0]).toMatchObject({
    candidateId: 'independent-candidate-1',
    slope: 'steep',
  });
  expect(captured[0].structures[0].footprint).toEqual(snapshot.property!.candidates![0].footprint);
  expect(imagery.styleRequests()).toBe(1);
});
