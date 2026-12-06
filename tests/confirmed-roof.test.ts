import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { estimateConfirmedRoof, InvalidRoofOutline } from '../src/lib/confirmed-roof';
import type {
  EstimateSelection,
  PropertyCoordinates,
  RoofProperty,
  RoofSlope,
} from '../src/lib/estimator-contract';
import { createPGliteLeadDatabase, type LeadDatabase } from '../src/lib/leads/database';
import { createEstimatorHandlers } from '../src/lib/leads/http';
import { createLeadService } from '../src/lib/leads/service';
import { footprintAreaSqFt } from '../src/lib/roof-estimate';
import { locatePublicRoofProperty } from '../src/lib/public-roof-property';

const origin = { latitude: 29.8553, longitude: -95.7261 };
function rectangle(widthFeet = 50, heightFeet = 40, eastFeet = 0): PropertyCoordinates[] {
  const latitudePerFoot = ((180 / Math.PI) * 0.3048) / 6_371_008.8;
  const longitudePerFoot = latitudePerFoot / Math.cos((origin.latitude * Math.PI) / 180);
  const west = origin.longitude + eastFeet * longitudePerFoot;
  return [
    { latitude: origin.latitude, longitude: west },
    { latitude: origin.latitude, longitude: west + widthFeet * longitudePerFoot },
    {
      latitude: origin.latitude + heightFeet * latitudePerFoot,
      longitude: west + widthFeet * longitudePerFoot,
    },
    { latitude: origin.latitude + heightFeet * latitudePerFoot, longitude: west },
    { latitude: origin.latitude, longitude: west },
  ];
}
const outline = rectangle();
const property = (): RoofProperty => ({
  status: 'selection_required',
  coordinates: origin,
  footprintSqFt: null,
  footprint: null,
  roofAreaSqFt: null,
  pitchRise: null,
  confidence: 'medium',
  source: 'Explicit synthetic public-data fixture',
  sourceUrl: 'https://example.invalid/fixture',
  attribution: [],
  assumptions: ['Synthetic test geometry.'],
  message: 'Select your roof.',
  requiresConfirmation: true,
  candidates: [
    {
      id: 'fixture:main',
      coordinates: origin,
      footprint: outline,
      footprintSqFt: footprintAreaSqFt(outline)!,
    },
  ],
});
const rates = JSON.stringify({
  approved: true,
  version: 'test-rates',
  currency: 'USD',
  materials: {
    'asphalt-shingles': { lowPerSqFt: 4.5, highPerSqFt: 8.5, wastePercent: 0 },
    'standing-seam-metal': { lowPerSqFt: 9, highPerSqFt: 17, wastePercent: 0 },
  },
});
const env = {
  NODE_ENV: 'test',
  SITE_URL: 'https://roof.example',
  ROOF_ESTIMATE_PRICING_JSON: rates,
};
function selection(slope: RoofSlope = 'medium'): EstimateSelection {
  return {
    material: 'asphalt-shingles',
    footprintConfirmed: true,
    structures: [
      { id: 'main', name: 'Main Roof', candidateId: 'fixture:main', footprint: outline, slope },
    ],
  };
}

test('four illustrated slope assumptions use exact pitch arithmetic, not a hardcoded area multiplier', () => {
  for (const [slope, rise] of [
    ['flat', 0],
    ['shallow', 4],
    ['medium', 7],
    ['steep', 10],
  ] as const) {
    const result = estimateConfirmedRoof(property(), selection(slope), env);
    assert.ok(Math.abs(result.estimate.footprintSqFt - 2000) < 1);
    assert.ok(Math.abs(result.estimate.roofAreaSqFt! - 2000 * Math.sqrt(1 + (rise / 12) ** 2)) < 1);
    assert.equal(result.property.confidence, 'medium');
    assert.match(result.estimate.assumptions.join(' '), /not a measured roof pitch/);
    if (slope === 'flat') {
      assert.equal(result.estimate.priceLow, null);
      assert.match(result.estimate.message, /roofing system and drainage/);
    } else {
      assert.equal(result.estimate.status, 'completed');
      assert.equal(
        result.estimate.priceLow,
        Math.floor((result.estimate.roofAreaSqFt! * 4.5) / 100) * 100,
      );
    }
  }
});

test('disjoint structures use their own slopes and one combined installed price with no extra waste', () => {
  const input = selection();
  input.structures!.push({
    id: 'garage',
    name: 'Garage',
    footprint: rectangle(20, 20, 100),
    slope: 'shallow',
  });
  const { estimate } = estimateConfirmedRoof(property(), input, env);
  const area = 2000 * Math.sqrt(1 + (7 / 12) ** 2) + 400 * Math.sqrt(1 + (4 / 12) ** 2);
  assert.ok(Math.abs(estimate.roofAreaSqFt! - area) < 1);
  assert.equal(estimate.structures!.length, 2);
  assert.equal(estimate.priceLow, Math.floor((estimate.roofAreaSqFt! * 4.5) / 100) * 100);
  assert.equal(estimate.priceHigh, Math.ceil((estimate.roofAreaSqFt! * 8.5) / 100) * 100);
  assert.equal(estimate.wastePercent, 0);
  assert.match(estimate.assumptions.join(' '), /no extra waste/);
});

test('duplicate and intersecting outlines cannot double count a roof, while a shared edge is allowed', () => {
  for (const east of [0, 10]) {
    const input = selection();
    input.structures!.push({
      id: 'addition',
      name: 'Addition',
      footprint: rectangle(50, 40, east),
      slope: 'medium',
    });
    assert.throws(() => estimateConfirmedRoof(property(), input, env), /overlap/);
  }
  const adjacent = selection();
  adjacent.structures!.push({
    id: 'addition',
    name: 'Addition',
    footprint: rectangle(50, 40, 50),
    slope: 'medium',
  });
  assert.equal(estimateConfirmedRoof(property(), adjacent, env).estimate.status, 'completed');
});

test('open, crossed, out-of-bounds and unknown-source geometry is rejected rather than priced', () => {
  const invalid = [
    outline.slice(0, -1),
    [outline[0], outline[2], outline[1], outline[3], outline[0]],
    rectangle(50, 40, 4000),
  ];
  for (const footprint of invalid) {
    const input = selection();
    input.structures![0].footprint = footprint;
    assert.throws(() => estimateConfirmedRoof(property(), input, env), InvalidRoofOutline);
  }
  const unknown = selection();
  unknown.structures![0].candidateId = 'unrelated-source';
  assert.throws(() => estimateConfirmedRoof(property(), unknown, env), /shown for this property/);
  assert.throws(() =>
    estimateConfirmedRoof(
      property(),
      { ...selection(), footprintConfirmed: false } as unknown as EstimateSelection,
      env,
    ),
  );
  assert.throws(() =>
    estimateConfirmedRoof(
      property(),
      { ...selection(), roofAreaSqFt: 99999 } as EstimateSelection,
      env,
    ),
  );
});

test('missing approved rates retain confirmed geometry without manufacturing a customer price', () => {
  const result = estimateConfirmedRoof(property(), selection(), {});
  assert.equal(result.property.confirmedOutline, true);
  assert.equal(result.estimate.status, 'manual_assessment');
  assert.equal(result.estimate.priceLow, null);
  assert.ok(result.estimate.roofAreaSqFt! > 2000);
});

test('public lookups can be explicitly disabled without sending a property to external services', async () => {
  const result = await locatePublicRoofProperty(
    { line1: '123 Example Street', city: 'Katy', state: 'TX', postalCode: '77449' },
    {
      env: { ROOF_PUBLIC_DATA_ENABLED: 'false' },
      fetchImpl: async () => {
        throw new Error('External request must not occur.');
      },
    },
  );
  assert.equal(result.status, 'manual_assessment');
  assert.equal(result.coordinates, null);
});

let database: LeadDatabase;
before(async () => {
  database = await createPGliteLeadDatabase();
});
after(async () => {
  await database.close();
});
beforeEach(async () => {
  await database.exec(
    'TRUNCATE storm_leads.leads, storm_leads.submission_keys, storm_leads.estimator_sessions, storm_leads.events, storm_leads.outbox, storm_leads.rate_limits CASCADE',
  );
});
let client = 0;
function request(action: string, body: unknown, cookie?: string) {
  return new Request(`${env.SITE_URL}/api/estimator/${action}`, {
    method: 'POST',
    headers: {
      origin: env.SITE_URL,
      'content-type': 'application/json',
      'x-forwarded-for': `198.51.100.${++client}`,
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}
async function start(service: ReturnType<typeof createLeadService>) {
  const handlers = createEstimatorHandlers({ env, getService: async () => service });
  const response = await handlers.leads(
    request('leads', {
      name: 'Roof Map Test',
      email: 'map-test@example.invalid',
      phone: '7135550142',
      address: { line1: '123 Example Street', city: 'Katy', state: 'TX', postalCode: '77449' },
      consent: true,
      website: '',
      startedAt: Date.now() - 5000,
      requestId: randomUUID(),
    }),
  );
  assert.equal(response.status, 201);
  return {
    handlers,
    cookie: response.headers.get('set-cookie')!.split(';')[0],
    leadId: (await response.json()).estimation.leadId as string,
  };
}

test('the real session API keeps one lead through public outline confirmation, slope pricing and same-area boundary edits', async () => {
  const service = createLeadService({ db: database, env, locateProperty: async () => property() });
  const { handlers, cookie, leadId } = await start(service);
  const found = await handlers.property(request('property', {}, cookie));
  const located = await found.json();
  assert.equal(located.estimation.stage, 'property_located');
  assert.equal(located.estimation.property.footprint, null);
  assert.equal((await service.findLead(leadId))!.estimate, null);
  const quoted = await handlers.estimate(request('estimate', selection(), cookie));
  assert.equal(quoted.status, 200);
  const first = (await service.findLead(leadId))!;
  assert.equal(first.estimatorStatus, 'completed');
  assert.equal(first.property!.structures!.length, 1);
  assert.equal(first.estimate!.status, 'completed');
  const edited = selection();
  edited.structures![0].footprint = rectangle(50, 40, 2);
  const saved = await handlers.estimate(request('estimate', edited, cookie));
  assert.equal(saved.status, 200);
  const second = (await service.findLead(leadId))!;
  assert.equal(second.estimate!.priceLow, first.estimate!.priceLow);
  assert.deepEqual(second.property!.structures![0].footprint, edited.structures![0].footprint);
  assert.equal(
    (await database.query('SELECT count(*) AS count FROM storm_leads.leads')).rows[0].count,
    1,
  );
});

test('a saved manual data failure can retry the map without duplicating the lead or erasing contact details', async () => {
  let next: RoofProperty = {
    ...property(),
    status: 'manual_assessment',
    candidates: [],
    coordinates: null,
  };
  const service = createLeadService({ db: database, env, locateProperty: async () => next });
  const { handlers, cookie, leadId } = await start(service);
  await handlers.property(request('property', {}, cookie));
  assert.equal((await service.findLead(leadId))!.estimatorStatus, 'manual_assessment');
  next = property();
  const retried = await handlers.property(request('property', { retry: true }, cookie));
  assert.equal(retried.status, 200);
  const snapshot = (await retried.json()).estimation;
  assert.equal(snapshot.leadId, leadId);
  assert.equal(snapshot.stage, 'property_located');
  assert.equal(snapshot.property.status, 'selection_required');
  assert.equal((await service.findLead(leadId))!.email, 'map-test@example.invalid');
});

test('invalid roof geometry never overwrites the saved lead or produces a price', async () => {
  const service = createLeadService({ db: database, env, locateProperty: async () => property() });
  const { handlers, cookie, leadId } = await start(service);
  await handlers.property(request('property', {}, cookie));
  const bad = selection();
  bad.structures![0].footprint = rectangle(50, 40, 4000);
  const response = await handlers.estimate(request('estimate', bad, cookie));
  assert.equal(response.status, 400);
  const lead = (await service.findLead(leadId))!;
  assert.equal(lead.estimate, null);
  assert.equal(lead.property!.status, 'selection_required');
  assert.equal(lead.email, 'map-test@example.invalid');
});
