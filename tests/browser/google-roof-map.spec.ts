import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { EstimatorSnapshot, RoofProperty } from '../../src/lib/estimator-contract';
import { readLead } from './test-settings';

// This fake SDK exercises the official API contract only. It supplies no Google imagery,
// branding or quality evidence, and it never contacts or bills Google Maps Platform.
const sdkFixture = String.raw`
(() => {
  const state = window.__googleRoofFixture = { maps: [], polygons: [], imports: [], removed: 0 };
  class Events {
    constructor() { this.listeners = {}; }
    addListener(name, callback) {
      (this.listeners[name] ||= []).push(callback);
      return { remove: () => { this.listeners[name] = this.listeners[name].filter((value) => value !== callback); } };
    }
    emit(name, value) { for (const callback of [...(this.listeners[name] || [])]) callback(value); }
  }
  class LatLng {
    constructor(latitude, longitude) {
      this.latitude = typeof latitude === 'object' ? latitude.lat : latitude;
      this.longitude = typeof latitude === 'object' ? latitude.lng : longitude;
    }
    lat() { return this.latitude; }
    lng() { return this.longitude; }
  }
  class LatLngBounds {
    constructor() { this.points = []; }
    extend(point) { this.points.push(point); return this; }
    isEmpty() { return this.points.length === 0; }
    getCenter() {
      return new LatLng(
        this.points.reduce((sum, point) => sum + (typeof point.lat === 'function' ? point.lat() : point.lat), 0) / this.points.length,
        this.points.reduce((sum, point) => sum + (typeof point.lng === 'function' ? point.lng() : point.lng), 0) / this.points.length,
      );
    }
  }
  class Map extends Events {
    constructor(element, options) {
      super(); this.element = element; this.options = { ...options }; this.bounds = [];
      state.maps.push(this);
      const fixture = document.createElement('div');
      fixture.dataset.googleSdkFixture = 'true';
      fixture.textContent = 'Google Maps SDK test fixture — no imagery';
      Object.assign(fixture.style, { background: '#dce2d5', color: '#263c2f', padding: '12px', height: '100%', boxSizing: 'border-box' });
      element.appendChild(fixture);
      this.pane = fixture;
      setTimeout(() => { this.emit('idle'); this.emit('tilesloaded'); }, 50);
    }
    getDiv() { return this.element; }
    fitBounds(bounds) { this.bounds.push(bounds.points || bounds); }
    setTilt(value) { this.options.tilt = value; }
    setHeading(value) { this.options.heading = value; }
    setCenter(value) { this.options.center = value; }
    setZoom(value) { this.options.zoom = value; }
    getZoom() { return this.options.zoom; }
    getCenter() { return new LatLng(this.options.center); }
    setOptions(value) { Object.assign(this.options, value); }
    get(key) { return this.options[key]; }
    set(key, value) { this.options[key] = value; }
    setMapTypeId(value) { this.options.mapTypeId = value; }
  }
  class Polygon extends Events {
    constructor(options) { super(); this.options = { ...options }; this.map = options.map; state.polygons.push(this); }
    setOptions(value) { Object.assign(this.options, value); }
    setMap(value) { this.map = value; if (!value) state.removed++; }
    setPath(value) { this.options.paths = value; }
    setPaths(value) { this.options.paths = value; }
    getPath() {
      const points = this.options.paths || [];
      return { getArray: () => points, getLength: () => points.length, forEach: (callback) => points.forEach(callback) };
    }
  }
  class OverlayView {
    setMap(value) {
      if (this.map && !value) this.onRemove?.();
      this.map = value;
      if (value) { this.onAdd?.(); this.draw?.(); }
    }
    getMap() { return this.map; }
    getPanes() { return { overlayLayer: this.map.pane, floatPane: this.map.pane, overlayMouseTarget: this.map.pane }; }
    getProjection() { return { fromLatLngToDivPixel: () => ({ x: 120, y: 130 }) }; }
  }
  const library = { Map, Polygon, OverlayView, LatLngBounds, LatLng, RenderingType: { RASTER: 'RASTER' } };
  const maps = {
    ...library,
    MapTypeId: { SATELLITE: 'satellite' },
    event: {
      clearInstanceListeners: (object) => { if (object.listeners) object.listeners = {}; },
      addListenerOnce: (object, name, callback) => {
        const listener = object.addListener(name, (...args) => { listener.remove(); callback(...args); });
        return listener;
      },
      trigger: (object, name, value) => object.emit?.(name, value),
    },
    importLibrary: async (name) => { state.imports.push(name); return library; },
  };
  window.google = { maps };
  const callback = new URL(document.currentScript.src).searchParams.get('callback');
  const parts = callback ? callback.split('.') : [];
  let owner = window;
  for (const part of parts.slice(0, -1)) owner = owner[part];
  if (parts.length) owner[parts.at(-1)]();
})();
`;

type FixtureState = {
  maps: {
    options: Record<string, unknown>;
    bounds: unknown[];
  }[];
  polygons: {
    options: Record<string, unknown>;
    map: unknown;
    emit: (name: string) => void;
  }[];
  imports: string[];
  removed: number;
};

declare global {
  interface Window {
    __googleRoofFixture?: FixtureState;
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
    assumptions: ['Independent geometry fixture, not a Google measurement.'],
    message: 'Choose and confirm the correct existing roof outline.',
    requiresConfirmation: true,
    imagery: {
      id: 'permitted-browser-fixture',
      label: 'Permitted editing imagery fixture',
      tiles: ['https://example.invalid/google-switch-tile/{z}/{x}/{y}.png'],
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

async function mockPermittedImagery(page: Page) {
  const image = await sharp({
    create: { width: 256, height: 256, channels: 3, background: '#737c64' },
  })
    .png()
    .toBuffer();
  await page.route('https://example.invalid/google-switch-tile/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: image }),
  );
}

async function mockSdk(page: Page) {
  let requests = 0;
  await page.route('https://maps.googleapis.com/maps/api/js?**', async (route) => {
    requests++;
    await route.fulfill({ contentType: 'application/javascript', body: sdkFixture });
  });
  return () => requests;
}

async function openQuote(page: Page) {
  await page.getByRole('button', { name: 'Get a free quote', exact: true }).click();
  const dialog = page.locator('#roof-quote-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function mockConfiguration(
  page: Page,
  options: { enabled?: boolean; linkedEditorPermission?: boolean } = {},
) {
  const { enabled = true, linkedEditorPermission = false } = options;
  let requests = 0;
  await page.route('**/api/estimator/map-config', (route) => {
    requests++;
    return route.fulfill({
      json: {
        ok: true,
        configuration: enabled
          ? {
              provider: 'google',
              googleMapsApiKey: 'browser-sdk-fixture-only-not-a-real-google-key',
              measurementSwitchAllowed: linkedEditorPermission,
            }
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

async function chooseFirstGoogleOutline(page: Page) {
  await expect
    .poll(() => page.evaluate(() => window.__googleRoofFixture?.maps.length || 0))
    .toBe(1);
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__googleRoofFixture?.polygons.filter((item) => item.map).length || 0,
      ),
    )
    .toBeGreaterThan(0);
  await page.evaluate(() => {
    const first = window.__googleRoofFixture?.polygons.find(
      (polygon) => polygon.map && polygon.options.clickable !== false,
    );
    if (!first) throw new Error('The Google SDK fixture received no selectable public outline.');
    first.emit('click');
  });
}

async function mapConstructionCount(page: Page) {
  return page.evaluate(() => window.__googleRoofFixture?.maps.length || 0);
}

test.beforeEach(async ({ context }) => {
  const key = randomUUID().replaceAll('-', '');
  await context.setExtraHTTPHeaders({
    'x-forwarded-for': `198.18.${parseInt(key.slice(0, 2), 16)}.${parseInt(key.slice(2, 4), 16)}`,
  });
});

test('Google initializes only after durable contact capture and displays the submitted address', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const property = propertyFixture();
  const sdkRequests = await mockSdk(page);
  const configurationRequests = await mockConfiguration(page);
  const googleUrls: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).hostname === 'maps.googleapis.com') googleUrls.push(request.url());
  });
  let savedLeadId: string | null = null;
  let releaseProperty!: () => void;
  const propertyGate = new Promise<void>((resolve) => {
    releaseProperty = resolve;
  });
  await page.route('**/api/estimator/property', async (route) => {
    await propertyGate;
    if (!savedLeadId) throw new Error('Public geometry was released before the real lead save.');
    await route.fulfill({
      json: {
        ok: true,
        active: true,
        estimation: { ...savedFixture(property), leadId: savedLeadId },
      },
    });
  });
  await page.goto('/');
  expect(sdkRequests()).toBe(0);
  expect(configurationRequests()).toBe(0);
  const dialog = await openQuote(page);
  await expect(dialog.getByLabel('Full name', { exact: true })).toBeVisible();
  expect(sdkRequests()).toBe(0);
  expect(configurationRequests()).toBe(0);
  const input = {
    name: 'Google Map Browser Fixture',
    email: `google-map-${randomUUID()}@example.invalid`,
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
    expect(sdkRequests()).toBe(0);
  } finally {
    releaseProperty();
  }
  await expect.poll(() => mapConstructionCount(page)).toBe(1);
  expect(sdkRequests()).toBe(1);
  expect(googleUrls.join(' ')).not.toContain(input.email);
  expect(googleUrls.join(' ')).not.toContain(input.phone);
  expect(googleUrls.join(' ')).not.toContain(encodeURIComponent(input.name));
  expect(await page.evaluate(() => window.__googleRoofFixture!.imports)).toEqual(['maps']);
  const address = dialog.getByText('123 Example Drive, Houston, TX 77001', { exact: true }).first();
  await expect(address).toBeVisible();
  const map = dialog.locator('[data-google-sdk-fixture]');
  await expect(map).toBeVisible();
  expect((await address.boundingBox())!.y).toBeLessThan((await map.boundingBox())!.y);
  const options = await page.evaluate(() => window.__googleRoofFixture!.maps[0].options);
  expect(options).toMatchObject({
    mapTypeId: 'satellite',
    tilt: 0,
    heading: 0,
    renderingType: 'RASTER',
    gestureHandling: 'cooperative',
  });
  expect(await page.evaluate(() => window.__googleRoofFixture!.maps[0].bounds[0])).toMatchObject({
    north: 29.75015,
    south: 29.75,
    west: -95.36,
  });
});

test('Google only selects existing independent outlines, with no tracing or boundary editing', async ({
  page,
}) => {
  const snapshot = await mockSavedSession(page);
  await mockConfiguration(page);
  await mockSdk(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  const confirmation = dialog.getByRole('checkbox', { name: /This outline matches/ });
  await expect(confirmation).toBeDisabled();
  await chooseFirstGoogleOutline(page);
  await expect(confirmation).toBeEnabled();
  await expect(dialog.getByText('Main Roof', { exact: true }).first()).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Trace a roof', exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Adjust outline', exact: true })).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Adjust outline in measurement view', exact: true }),
  ).toHaveCount(0);
  await expect(dialog.locator('canvas.maplibregl-canvas')).toHaveCount(0);
  const polygonOptions = await page.evaluate(() =>
    window.__googleRoofFixture!.polygons.map(({ options }) => ({
      editable: options.editable,
      draggable: options.draggable,
      fillOpacity: options.fillOpacity,
    })),
  );
  expect(polygonOptions.every((options) => options.editable === false)).toBe(true);
  expect(polygonOptions.every((options) => options.draggable === false)).toBe(true);
  expect(new Set(polygonOptions.map((options) => options.fillOpacity)).size).toBeGreaterThan(1);

  let selection: { structures: { footprint: unknown; candidateId: string }[] } | null = null;
  await page.route('**/api/estimator/estimate', async (route) => {
    selection = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      json: { ok: false, message: 'Independent geometry fixture captured.' },
    });
  });
  await confirmation.check();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Independent geometry fixture captured.');
  const submitted = selection as {
    structures: { footprint: unknown; candidateId: string }[];
  } | null;
  expect(submitted?.structures[0].candidateId).toBe('independent-candidate-1');
  expect(submitted?.structures[0].footprint).toEqual(snapshot.property!.candidates![0].footprint);
});

test('slope changes, result presentation and drawer reopening reuse the same Google map', async ({
  page,
}) => {
  let snapshot = savedFixture();
  await page.route('**/api/estimator/session', (route) =>
    route.fulfill({ json: { ok: true, active: true, estimation: snapshot } }),
  );
  await mockConfiguration(page);
  const sdkRequests = await mockSdk(page);
  await page.route('**/api/estimator/estimate', async (route) => {
    const selection = route.request().postDataJSON();
    // Result UI fixture only: backend arithmetic and durable completion have independent tests.
    snapshot = {
      ...snapshot,
      stage: 'completed',
      property: { ...snapshot.property!, status: 'located', structures: selection.structures },
      estimate: {
        status: 'completed',
        material: selection.material,
        footprintSqFt: 2200,
        roofAreaSqFt: 2860,
        pitchRise: 10,
        wastePercent: 0,
        priceLow: 25000,
        priceHigh: 49000,
        currency: 'USD',
        confidence: 'medium',
        assumptions: ['Browser result fixture, not a Google measurement or actual quote.'],
        pricingVersion: 'browser-fixture-only',
        message: 'Preliminary browser result fixture.',
      },
    };
    await route.fulfill({ json: { ok: true, active: true, estimation: snapshot } });
  });
  await page.goto('/');
  const dialog = await openQuote(page);
  await chooseFirstGoogleOutline(page);
  await dialog.getByRole('radio', { name: 'Steep', exact: true }).check();
  await dialog.getByLabel('Roofing material', { exact: true }).selectOption('standing-seam-metal');
  expect(await mapConstructionCount(page)).toBe(1);
  await dialog.getByRole('checkbox', { name: /This outline matches/ }).check();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(
    dialog.getByRole('region', { name: 'Preliminary roofing estimate', exact: true }),
  ).toBeVisible();
  await expect(dialog.locator('[data-google-sdk-fixture]')).toBeVisible();
  expect(await mapConstructionCount(page)).toBe(1);
  await dialog.getByRole('button', { name: 'Close roofing estimator', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  const sessionRevalidation = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/estimator/session',
  );
  await openQuote(page);
  const resumed = await (await sessionRevalidation).json();
  expect(resumed.estimation.leadId).toBe(snapshot.leadId);
  await expect(
    dialog.getByRole('region', { name: 'Preliminary roofing estimate', exact: true }),
  ).toBeVisible();
  await expect(dialog.locator('[data-google-sdk-fixture]')).toBeVisible();
  expect(await mapConstructionCount(page)).toBe(1);
  expect(sdkRequests()).toBe(1);
});

test('an explicitly licensed editing switch preserves selected geometry and slope without reloading Google', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const snapshot = await mockSavedSession(page);
  const sdkRequests = await mockSdk(page);
  await mockConfiguration(page, { linkedEditorPermission: true });
  await mockPermittedImagery(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const dialog = await openQuote(page);
  await chooseFirstGoogleOutline(page);
  await dialog.getByRole('radio', { name: 'Steep', exact: true }).check();
  await dialog.getByLabel('Roofing material', { exact: true }).selectOption('standing-seam-metal');
  expect(await mapConstructionCount(page)).toBe(1);
  await dialog
    .getByRole('button', { name: 'Adjust outline in measurement view', exact: true })
    .click();
  await expect(dialog.locator('[data-google-sdk-fixture]')).not.toBeVisible();
  const canvas = dialog.locator('canvas.maplibregl-canvas');
  await expect(canvas).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Steep', exact: true })).toBeChecked();
  const adjust = dialog.getByRole('button', { name: 'Adjust outline', exact: true });
  await expect(adjust).toBeEnabled({ timeout: 15_000 });
  await adjust.click();
  await dialog.getByText('Adjust a corner with buttons', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Move corner right', exact: true }).click();
  await dialog.getByRole('button', { name: 'Done adjusting', exact: true }).click();
  await dialog.getByRole('button', { name: 'Back to satellite view', exact: true }).click();
  await expect(dialog.locator('[data-google-sdk-fixture]')).toBeVisible();
  await expect(canvas).not.toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Steep', exact: true })).toBeChecked();
  await expect(dialog.getByLabel('Roofing material', { exact: true })).toHaveValue(
    'standing-seam-metal',
  );
  expect(await mapConstructionCount(page)).toBe(1);
  expect(sdkRequests()).toBe(1);
  let selection: { structures: { footprint: { longitude: number }[]; slope: string }[] } | null =
    null;
  await page.route('**/api/estimator/estimate', async (route) => {
    selection = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      json: { ok: false, message: 'Edited geometry fixture captured.' },
    });
  });
  await dialog.getByRole('checkbox', { name: /This outline matches/ }).check();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Edited geometry fixture captured.');
  const submitted = selection as {
    structures: { footprint: { longitude: number }[]; slope: string }[];
  } | null;
  expect(submitted?.structures[0].slope).toBe('steep');
  expect(submitted?.structures[0].footprint[0].longitude).toBeGreaterThan(
    snapshot.property!.candidates![0].footprint[0].longitude,
  );
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test('missing Google configuration uses the existing permitted imagery without requesting the SDK', async ({
  page,
}) => {
  await mockSavedSession(page);
  await mockConfiguration(page, { enabled: false });
  const sdkRequests = await mockSdk(page);
  await mockPermittedImagery(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  await expect(dialog.locator('canvas.maplibregl-canvas')).toBeVisible();
  const adjust = dialog.getByRole('button', { name: 'Adjust outline', exact: true });
  await expect(adjust).toBeEnabled({ timeout: 15_000 });
  await adjust.click();
  await expect(dialog.getByRole('button', { name: 'Trace a roof', exact: true })).toHaveCount(1);
  expect(sdkRequests()).toBe(0);
});

test('a blocked Google SDK falls back without erasing the saved lead or re-requesting contact details', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await mockSavedSession(page);
  await mockConfiguration(page);
  await mockPermittedImagery(page);
  let sdkRequests = 0;
  await page.route('https://maps.googleapis.com/maps/api/js?**', async (route) => {
    sdkRequests++;
    await route.abort('failed');
  });
  let leadRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/estimator/leads') leadRequests++;
  });
  await page.goto('/');
  const dialog = await openQuote(page);
  await expect(dialog.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByLabel('Full name', { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole('radio')).toHaveCount(4);
  expect(sdkRequests).toBe(1);
  expect(leadRequests).toBe(0);
});

test('Google authorization rejection before map construction retains permitted editing fallback', async ({
  page,
}) => {
  await mockSavedSession(page);
  await mockConfiguration(page);
  await mockPermittedImagery(page);
  await page.route('https://maps.googleapis.com/maps/api/js?**', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `${sdkFixture}\nqueueMicrotask(() => window.gm_authFailure?.());`,
    }),
  );
  await page.goto('/');
  const dialog = await openQuote(page);
  await expect(dialog.locator('canvas.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
  await expect(dialog.locator('[data-google-sdk-fixture]')).not.toBeVisible();
  await expect(dialog.getByLabel('Full name', { exact: true })).toHaveCount(0);
  const adjust = dialog.getByRole('button', { name: 'Adjust outline', exact: true });
  await expect(adjust).toBeEnabled({ timeout: 15_000 });
});

test('post-construction Google failure offers inspection without an unlicensed linked editing view', async ({
  page,
}) => {
  await mockSavedSession(page);
  await mockConfiguration(page);
  await mockSdk(page);
  await page.goto('/');
  const dialog = await openQuote(page);
  await chooseFirstGoogleOutline(page);
  await page.evaluate(() => window.gm_authFailure?.());
  await expect(dialog.getByText(/Satellite imagery is unavailable/i).first()).toBeVisible();
  await expect(dialog.locator('canvas.maplibregl-canvas')).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Adjust outline in measurement view', exact: true }),
  ).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Request a manual assessment', exact: true }),
  ).toBeVisible();
  expect(await mapConstructionCount(page)).toBe(1);
});
