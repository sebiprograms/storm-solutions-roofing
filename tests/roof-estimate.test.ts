import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateEstimate,
  calculateRoofSurfaceArea,
  footprintAreaSqFt,
  isPublicHttpsEndpoint,
  locateProperty,
  type RoofEnvironment,
} from '../src/lib/roof-estimate';
import {
  propertyAddressSchema,
  type PropertyCoordinates,
  type PropertyAddress,
  type RoofProperty,
} from '../src/lib/estimator-contract';

const address: PropertyAddress = {
  line1: '123 Example Street',
  city: 'Houston',
  state: 'TX',
  postalCode: '77001',
};
const latitude = 29.7604;
const longitude = -95.3698;
const metersPerDegree = (6_371_008.8 * Math.PI) / 180;
const widthDegrees = (40 * 0.3048) / (metersPerDegree * Math.cos((latitude * Math.PI) / 180));
const heightDegrees = (60 * 0.3048) / metersPerDegree;
const polygon: PropertyCoordinates[] = [
  { latitude, longitude },
  { latitude, longitude: longitude + widthDegrees },
  { latitude: latitude + heightDegrees, longitude: longitude + widthDegrees },
  { latitude: latitude + heightDegrees, longitude },
  { latitude, longitude },
];
const coordinates = {
  latitude: latitude + heightDegrees / 2,
  longitude: longitude + widthDegrees / 2,
};
const licensedEnv: RoofEnvironment = {
  ROOF_PROPERTY_PROVIDER_URL: 'https://measurements.example/lookup',
  ROOF_PROPERTY_PROVIDER_TOKEN: 'test-provider-credential',
  ROOF_PROPERTY_PROVIDER_LICENSE_CONFIRMED: 'true',
  ROOF_PROPERTY_PROVIDER_SOURCE_NAME: 'Licensed test measurement service',
  ROOF_PROPERTY_PROVIDER_SOURCE_URL: 'https://measurements.example/license',
};
const responseData = () => ({
  address,
  coordinates,
  footprint: polygon,
  pitchRise: 6,
  confidence: 'high',
});
const pricing = {
  approved: true,
  version: 'test-rates-v1',
  currency: 'USD',
  materials: {
    'asphalt-shingles': { lowPerSqFt: 5, highPerSqFt: 8, wastePercent: 10 },
    'standing-seam-metal': { lowPerSqFt: 10, highPerSqFt: 16, wastePercent: 0 },
  },
};
const withPricing = { ROOF_ESTIMATE_PRICING_JSON: JSON.stringify(pricing) };
const neverFetch: typeof fetch = async () => {
  throw new Error('Unexpected request');
};
const json = (data: unknown) =>
  new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });

function property(overrides: Partial<RoofProperty> = {}): RoofProperty {
  return {
    status: 'located',
    coordinates,
    footprintSqFt: footprintAreaSqFt(polygon),
    footprint: polygon,
    roofAreaSqFt: null,
    pitchRise: 6,
    confidence: 'high',
    source: 'Licensed test data',
    sourceUrl: 'https://measurements.example/license',
    attribution: [],
    assumptions: [],
    message: 'Confirm the mapped outline.',
    requiresConfirmation: true,
    ...overrides,
  };
}

test('complete property addresses require a street, city, recognized state and valid ZIP', () => {
  assert.equal(propertyAddressSchema.safeParse(address).success, true);
  assert.equal(
    propertyAddressSchema.safeParse({ ...address, line1: 'Example Street' }).success,
    false,
  );
  assert.equal(propertyAddressSchema.safeParse({ ...address, city: '' }).success, false);
  assert.equal(propertyAddressSchema.safeParse({ ...address, state: 'ZZ' }).success, false);
  assert.equal(propertyAddressSchema.safeParse({ ...address, postalCode: '770' }).success, false);
  assert.equal(
    propertyAddressSchema.parse({ ...address, state: 'tx', postalCode: '77001-1234' }).state,
    'TX',
  );
});

test('footprints use actual polygon area and reject open, crossing, excessive and invalid rings', () => {
  assert.ok(Math.abs(footprintAreaSqFt(polygon)! - 2400) < 1);
  assert.equal(footprintAreaSqFt(polygon.slice(0, -1)), null);
  assert.equal(
    footprintAreaSqFt([polygon[0], polygon[2], polygon[1], polygon[3], polygon[0]]),
    null,
  );
  assert.equal(
    footprintAreaSqFt([
      polygon[0],
      polygon[1],
      polygon[2],
      { latitude, longitude: longitude + widthDegrees / 2 },
      polygon[3],
      polygon[0],
    ]),
    null,
  );
  assert.equal(
    footprintAreaSqFt([
      ...polygon.slice(0, 2),
      { latitude: Number.NaN, longitude },
      ...polygon.slice(2),
    ]),
    null,
  );
  assert.equal(footprintAreaSqFt(Array.from({ length: 501 }, () => polygon[0])), null);
  assert.equal(footprintAreaSqFt([polygon[0], polygon[0], ...polygon.slice(1)]), null);
});

test('surface area responds deterministically to pitch and rejects impossible numeric input', () => {
  assert.equal(calculateRoofSurfaceArea(2400, 0), 2400);
  assert.equal(calculateRoofSurfaceArea(2400, 6), 2683.3);
  assert.equal(calculateRoofSurfaceArea(2400, 12), 3394.1);
  assert.equal(calculateRoofSurfaceArea(2400, -1), null);
  assert.equal(calculateRoofSurfaceArea(2400, Number.POSITIVE_INFINITY), null);
  assert.equal(calculateRoofSurfaceArea(1_000_000, 6), null);
});

test('licensed provider receives contact address only in POST body and never follows redirects', async () => {
  let calls = 0;
  const found = await locateProperty(address, {
    env: licensedEnv,
    fetchImpl: async (url, init) => {
      calls++;
      assert.equal(String(url), licensedEnv.ROOF_PROPERTY_PROVIDER_URL);
      assert.equal(new URL(String(url)).search, '');
      assert.equal(init?.method, 'POST');
      assert.equal(init?.redirect, 'error');
      assert.equal(init?.cache, 'no-store');
      assert.ok(init?.signal instanceof AbortSignal);
      assert.equal(
        new Headers(init?.headers).get('authorization'),
        'Bearer test-provider-credential',
      );
      assert.deepEqual(JSON.parse(String(init?.body)), { address });
      return json(responseData());
    },
  });
  assert.equal(calls, 1);
  assert.equal(found.status, 'located');
  assert.ok(Math.abs(found.footprintSqFt! - 2400) < 1);
  assert.equal(found.requiresConfirmation, true);
  assert.equal(found.attribution[0].label, licensedEnv.ROOF_PROPERTY_PROVIDER_SOURCE_NAME);
});

test('incomplete licensing configuration does not contact the measurement provider', async () => {
  const found = await locateProperty(address, {
    env: { ...licensedEnv, ROOF_PROPERTY_PROVIDER_LICENSE_CONFIRMED: undefined },
    fetchImpl: neverFetch,
  });
  assert.equal(found.status, 'manual_assessment');
  assert.equal(found.footprint, null);
});

test('mismatched addresses and invalid or implausible roof data fall back to manual assessment', async () => {
  for (const data of [
    { ...responseData(), address: { ...address, line1: '125 Example Street' } },
    { ...responseData(), footprint: polygon.slice(0, -1) },
    { ...responseData(), roofAreaSqFt: 100 },
    { ...responseData(), roofAreaSqFt: 50_000 },
    { ...responseData(), coordinates: { latitude: 30, longitude: -97 } },
  ]) {
    const found = await locateProperty(address, {
      env: licensedEnv,
      fetchImpl: async () => json(data),
    });
    assert.equal(found.status, 'manual_assessment');
    assert.equal(found.footprint, null);
  }
});

test('provider failures and oversized responses never fabricate a roof or echo remote errors', async () => {
  for (const fetchImpl of [
    async () => new Response('private remote error', { status: 503 }),
    async () => new Response('x'.repeat(2_000_001)),
    async () => {
      throw new Error('credential and address must not leak');
    },
  ] as (typeof fetch)[]) {
    const found = await locateProperty(address, { env: licensedEnv, fetchImpl });
    assert.equal(found.status, 'manual_assessment');
    assert.equal(found.coordinates, null);
    assert.doesNotMatch(JSON.stringify(found), /private remote|credential and address/);
  }
});

const censusCsv = () =>
  `"property","123 Example Street, Houston, TX, 77001","Match","Exact","123 EXAMPLE ST, HOUSTON, TX, 77001","${longitude},${latitude}","123","L"\n`;
const osmWay = (
  id = 1,
  tags = {
    building: 'house',
    'addr:housenumber': '123',
    'addr:street': 'Example St',
    'roof:angle': '26.565051',
  },
) => ({
  type: 'way',
  id,
  tags,
  geometry: polygon.map((point) => ({ lat: point.latitude, lon: point.longitude })),
});
const osmEnv = { ROOF_FOOTPRINT_OVERPASS_URL: 'https://footprints.example/api/interpreter' };

function openDataFetch(
  elements: unknown[],
  observe?: (url: string, init?: RequestInit) => void,
): typeof fetch {
  return async (url, init) => {
    observe?.(String(url), init);
    return String(url).includes('census.gov') ? new Response(censusCsv()) : json({ elements });
  };
}

test('Census location is POSTed without URL PII and an exactly addressed mapped building can be used', async () => {
  const found = await locateProperty(address, {
    env: osmEnv,
    fetchImpl: openDataFetch([osmWay()], (url, init) => {
      assert.equal(new URL(url).search, '');
      assert.equal(init?.method, 'POST');
      if (url.includes('census.gov')) {
        assert.ok(init?.body instanceof FormData);
        assert.equal(init.body.get('benchmark'), 'Public_AR_Current');
        assert.ok(init.body.get('addressFile') instanceof Blob);
      } else {
        assert.ok(init?.body instanceof URLSearchParams);
        assert.match(String(init?.body), /data=/);
      }
    }),
  });
  assert.equal(found.status, 'located');
  assert.equal(found.confidence, 'medium');
  assert.equal(found.pitchRise, 6);
  assert.ok(
    found.attribution.some(
      (item) => item.label.includes('OpenStreetMap') && item.url.includes('copyright'),
    ),
  );
});

test('nearest buildings are never selected from Census interpolation without a matching address', async () => {
  const found = await locateProperty(address, {
    env: osmEnv,
    fetchImpl: openDataFetch([
      osmWay(1, {
        building: 'house',
        'addr:housenumber': '125',
        'addr:street': 'Example Street',
        'roof:angle': '20',
      }),
    ]),
  });
  assert.equal(found.status, 'manual_assessment');
  assert.equal(found.footprintSqFt, null);
  assert.equal(found.confidence, 'low');
  assert.deepEqual(found.coordinates, { latitude, longitude });
});

test('an exact geocoder status still needs to match the submitted city, state and ZIP', async () => {
  let calls = 0;
  const found = await locateProperty(address, {
    env: osmEnv,
    fetchImpl: async () => {
      calls++;
      return new Response(
        censusCsv().replace(
          '123 EXAMPLE ST, HOUSTON, TX, 77001',
          '123 EXAMPLE ST, DALLAS, TX, 75201',
        ),
      );
    },
  });
  assert.equal(calls, 1);
  assert.equal(found.status, 'manual_assessment');
  assert.equal(found.coordinates, null);
});

test('ambiguous buildings, missing providers and provider failures retain approximate location only', async () => {
  const ambiguous = await locateProperty(address, {
    env: osmEnv,
    fetchImpl: openDataFetch([osmWay(1), osmWay(2)]),
  });
  assert.equal(ambiguous.status, 'manual_assessment');
  const unconfigured = await locateProperty(address, { env: {}, fetchImpl: openDataFetch([]) });
  assert.equal(unconfigured.status, 'manual_assessment');
  assert.deepEqual(unconfigured.coordinates, { latitude, longitude });
  assert.match(unconfigured.assumptions.join(' '), /interpolated/);
  const unavailable = await locateProperty(address, {
    env: osmEnv,
    fetchImpl: async (url) =>
      String(url).includes('census.gov')
        ? new Response(censusCsv())
        : new Response('busy', { status: 429 }),
  });
  assert.deepEqual(unavailable.coordinates, { latitude, longitude });
  assert.equal(unavailable.footprintSqFt, null);
});

test('a matching address node inside one building provides explicit evidence instead of nearest-neighbor guessing', async () => {
  const way = osmWay(1, {
    building: 'house',
    'addr:housenumber': '',
    'addr:street': '',
    'roof:angle': '',
  });
  const node = {
    type: 'node',
    id: 99,
    lat: coordinates.latitude,
    lon: coordinates.longitude,
    tags: { 'addr:housenumber': '123', 'addr:street': 'Example Street', 'addr:postcode': '77001' },
  };
  const found = await locateProperty(address, {
    env: osmEnv,
    fetchImpl: openDataFetch([way, node]),
  });
  assert.equal(found.status, 'located');
  assert.equal(found.pitchRise, null);
});

test('complete estimates require confirmation, reliable geometry, slope, and explicitly approved rates', () => {
  const selection = { material: 'asphalt-shingles' as const, footprintConfirmed: true as const };
  const done = calculateEstimate(property(), selection, withPricing);
  assert.equal(done.status, 'completed');
  assert.equal(done.pricingVersion, 'test-rates-v1');
  assert.equal(done.confidence, 'medium');
  assert.equal(done.roofAreaSqFt, 2683.3);
  assert.equal(done.priceLow, 14700);
  assert.equal(done.priceHigh, 23700);
  assert.ok(done.assumptions.some((value) => value.includes('6:12')));
  assert.equal(
    calculateEstimate(property(), { ...selection, footprintConfirmed: false } as never, withPricing)
      .status,
    'manual_assessment',
  );
  assert.equal(
    calculateEstimate(property({ confidence: 'low' }), selection, withPricing).status,
    'manual_assessment',
  );
  assert.equal(
    calculateEstimate(property({ footprintSqFt: 10_000 }), selection, withPricing).status,
    'manual_assessment',
  );
  assert.equal(
    calculateEstimate(property({ pitchRise: null }), selection, withPricing).status,
    'manual_assessment',
  );
  assert.equal(calculateEstimate(property(), selection, {}).status, 'manual_assessment');
  assert.equal(
    calculateEstimate(property(), selection, {
      ROOF_ESTIMATE_PRICING_JSON: JSON.stringify({ ...pricing, approved: false }),
    }).status,
    'manual_assessment',
  );
  assert.equal(
    calculateEstimate(property(), selection, { ROOF_ESTIMATE_PRICING_JSON: '{invalid json' })
      .status,
    'manual_assessment',
  );
});

test('visitor slope assumptions update area, while a supplied measured surface is preserved when slope is unchanged', () => {
  const measured = property({ roofAreaSqFt: 3000 });
  const selection = { material: 'standing-seam-metal' as const, footprintConfirmed: true as const };
  const done = calculateEstimate(measured, selection, withPricing);
  assert.equal(done.roofAreaSqFt, 3000);
  assert.equal(done.priceLow, 30000);
  assert.equal(done.priceHigh, 48000);
  assert.equal(
    calculateEstimate(measured, { ...selection, pitchRise: 12 }, withPricing).roofAreaSqFt,
    3394.1,
  );
});

test('the measurement-adapter path independently gates flat rates and uses horizontal area once', () => {
  const configured = {
    ...pricing,
    materials: {
      ...pricing.materials,
      'flat-roofing': {
        lowPerSqFt: 6,
        highPerSqFt: 12,
        wastePercent: 0,
        contractorApproved: false,
      },
    },
  };
  const preview: RoofEnvironment = {
    NODE_ENV: 'production',
    VERCEL_ENV: 'preview',
    ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT: 'true',
    ROOF_ESTIMATE_PRICING_JSON: JSON.stringify(configured),
  };
  const selection = { material: 'flat-roofing' as const, footprintConfirmed: true as const };
  const flat = property({ pitchRise: 0, roofAreaSqFt: 3000 });
  const estimate = calculateEstimate(flat, selection, preview);
  assert.equal(estimate.status, 'completed');
  assert.equal(estimate.roofAreaSqFt, flat.footprintSqFt);
  assert.equal(estimate.pitchRise, 0);
  assert.equal(estimate.wastePercent, 0);
  assert.equal(estimate.pricingApproval, 'provisional');
  assert.equal(estimate.priceLow, 14400);
  assert.equal(estimate.priceHigh, 28800);
  assert.match(estimate.assumptions.join(' '), /provisional preview/);
  assert.equal(
    calculateEstimate(flat, selection, { ...preview, VERCEL_ENV: 'production' }).priceLow,
    null,
  );
  assert.equal(calculateEstimate(property(), selection, preview).priceLow, null);
  for (const material of ['asphalt-shingles', 'standing-seam-metal'] as const) {
    assert.equal(calculateEstimate(flat, { ...selection, material }, preview).priceLow, null);
    const input = { ...selection, material };
    assert.deepEqual(
      calculateEstimate(property(), input, preview),
      calculateEstimate(property(), input, withPricing),
    );
  }
});

test('endpoint validation rejects plaintext, credentials, queries and private destinations', () => {
  assert.equal(isPublicHttpsEndpoint('https://measurements.example/lookup'), true);
  for (const url of [
    'http://example.com',
    'https://user:pass@example.com',
    'https://example.com/?key=secret',
    'https://localhost',
    'https://127.0.0.1',
    'https://10.0.0.5',
    'https://169.254.169.254',
    'https://172.16.0.5',
    'https://192.168.1.2',
    'https://[::1]',
    'https://service.internal',
  ]) {
    assert.equal(isPublicHttpsEndpoint(url), false, url);
  }
});
