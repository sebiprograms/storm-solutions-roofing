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
import { PROPERTY_MATCH_VERSION } from '../src/lib/property-match-policy';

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
function flatEnvironment(contractorApproved = false, maxAreaSqFt?: number) {
  const pricing = JSON.parse(rates);
  pricing.materials['flat-roofing'] = {
    lowPerSqFt: 6,
    highPerSqFt: 12,
    wastePercent: 0,
    contractorApproved,
    ...(maxAreaSqFt === undefined ? {} : { maxAreaSqFt }),
  };
  return {
    ...env,
    ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT: 'true',
    ROOF_ESTIMATE_PRICING_JSON: JSON.stringify(pricing),
  };
}
function selection(slope: RoofSlope = 'medium'): EstimateSelection {
  return {
    material: 'asphalt-shingles',
    footprintConfirmed: true,
    structures: [
      { id: 'main', name: 'Main Roof', candidateId: 'fixture:main', footprint: outline, slope },
    ],
  };
}

function flatSelection(): EstimateSelection {
  return { ...selection('flat'), material: 'flat-roofing' };
}

test('flat roofing is priced separately with a 1.0 slope multiplier and one installed charge', () => {
  const { property: confirmed, estimate } = estimateConfirmedRoof(
    property(),
    flatSelection(),
    flatEnvironment(),
  );
  assert.equal(estimate.status, 'completed');
  assert.equal(estimate.material, 'flat-roofing');
  assert.equal(estimate.pitchRise, 0);
  assert.equal(estimate.roofAreaSqFt, estimate.footprintSqFt);
  assert.equal(estimate.priceLow, 12000);
  assert.equal(estimate.priceHigh, 24000);
  assert.equal(estimate.wastePercent, 0);
  assert.equal(estimate.pricingApproval, 'provisional');
  assert.equal(confirmed.structures![0].slope, 'flat');
  assert.match(estimate.assumptions.join(' '), /provisional preview rates/);
  assert.match(estimate.assumptions.join(' '), /no separate labor charge or extra waste/);
  assert.match(estimate.assumptions.join(' '), /multiplier: 1\.0/);
});

test('unapproved flat prices require explicit preview or local permission and cannot run in production', () => {
  const rates = flatEnvironment();
  for (const context of [
    { NODE_ENV: 'production', VERCEL_ENV: 'preview' },
    { NODE_ENV: 'test' },
    { NODE_ENV: 'development' },
  ]) {
    assert.equal(
      estimateConfirmedRoof(property(), flatSelection(), { ...rates, ...context }).estimate.status,
      'completed',
    );
  }
  for (const context of [
    { NODE_ENV: 'production', VERCEL_ENV: 'production' },
    { NODE_ENV: 'test', VERCEL_ENV: 'production' },
    { NODE_ENV: 'development', VERCEL_ENV: 'production' },
    { NODE_ENV: 'production' },
    { NODE_ENV: 'test', ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT: 'false' },
    { VERCEL_ENV: 'preview', ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT: undefined },
  ]) {
    const result = estimateConfirmedRoof(property(), flatSelection(), { ...rates, ...context });
    assert.equal(result.estimate.status, 'manual_assessment');
    assert.equal(result.estimate.priceLow, null);
    assert.equal(result.estimate.priceHigh, null);
    assert.equal(result.property.confirmedOutline, true);
  }
  const approved = estimateConfirmedRoof(property(), flatSelection(), {
    ...flatEnvironment(true),
    NODE_ENV: 'production',
    VERCEL_ENV: 'production',
    ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT: undefined,
  });
  assert.equal(approved.estimate.status, 'completed');
  assert.equal(approved.estimate.pricingApproval, 'approved');
  assert.equal(
    approved.estimate.assumptions.some((entry) => /provisional preview/.test(entry)),
    false,
  );
  const globallyUnapproved = JSON.parse(flatEnvironment(true).ROOF_ESTIMATE_PRICING_JSON);
  globallyUnapproved.approved = false;
  assert.equal(
    estimateConfirmedRoof(property(), flatSelection(), {
      ...flatEnvironment(),
      ROOF_ESTIMATE_PRICING_JSON: JSON.stringify(globallyUnapproved),
    }).estimate.priceLow,
    null,
  );
});

test('flat configuration cannot change approved pitched rates or add a second waste allowance', () => {
  for (const flat of [
    { lowPerSqFt: 6, highPerSqFt: 12, contractorApproved: false, wastePercent: 10 },
    { lowPerSqFt: 12, highPerSqFt: 6, contractorApproved: false, wastePercent: 0 },
    { lowPerSqFt: 6, highPerSqFt: 12, wastePercent: 0 },
    { lowPerSqFt: 6, highPerSqFt: 12, contractorApproved: true, wastePercent: 0, maxAreaSqFt: -1 },
  ]) {
    const configured = JSON.parse(rates);
    configured.materials['flat-roofing'] = flat;
    const invalidFlat = {
      ...flatEnvironment(),
      ROOF_ESTIMATE_PRICING_JSON: JSON.stringify(configured),
    };
    assert.equal(
      estimateConfirmedRoof(property(), flatSelection(), invalidFlat).estimate.priceLow,
      null,
    );
    for (const material of ['asphalt-shingles', 'standing-seam-metal'] as const) {
      const input = { ...selection(), material };
      assert.deepEqual(
        estimateConfirmedRoof(property(), input, invalidFlat).estimate,
        estimateConfirmedRoof(property(), input, env).estimate,
      );
    }
  }
});

test('flat material/slope mismatches and mixed systems retain measurements for manual review', () => {
  for (const slope of ['shallow', 'medium', 'steep'] as const) {
    const result = estimateConfirmedRoof(
      property(),
      { ...selection(slope), material: 'flat-roofing' },
      flatEnvironment(),
    );
    assert.equal(result.estimate.priceLow, null);
    assert.match(result.estimate.message, /requires a confirmed flat roof/);
  }
  for (const material of ['asphalt-shingles', 'standing-seam-metal'] as const) {
    const result = estimateConfirmedRoof(
      property(),
      { ...selection('flat'), material },
      flatEnvironment(),
    );
    assert.equal(result.estimate.priceLow, null);
    assert.equal(result.property.structures![0].slope, 'flat');
  }
  for (const material of ['asphalt-shingles', 'flat-roofing'] as const) {
    const input = { ...flatSelection(), material };
    input.structures!.push({
      id: 'pitched',
      name: 'Pitched addition',
      footprint: rectangle(20, 20, 100),
      slope: 'steep',
    });
    const result = estimateConfirmedRoof(property(), input, flatEnvironment());
    assert.equal(result.estimate.priceLow, null);
    assert.match(result.estimate.message, /combines flat and pitched/);
    assert.equal(result.property.structures!.length, 2);
  }
});

test('conservative flat review guards cover large, multiple, complex and unreliable outlines', () => {
  const large = flatSelection();
  large.structures![0].footprint = rectangle(110, 100);
  const multiple = flatSelection();
  multiple.structures!.push({
    id: 'garage',
    name: 'Flat garage',
    footprint: rectangle(20, 20, 100),
    slope: 'flat',
  });
  const complex = flatSelection();
  const latitudePerFoot = ((180 / Math.PI) * 0.3048) / 6_371_008.8;
  const longitudePerFoot = latitudePerFoot / Math.cos((origin.latitude * Math.PI) / 180);
  const points = Array.from({ length: 21 }, (_, index) => ({
    latitude: origin.latitude + Math.sin((index * 2 * Math.PI) / 21) * 30 * latitudePerFoot,
    longitude: origin.longitude + Math.cos((index * 2 * Math.PI) / 21) * 30 * longitudePerFoot,
  }));
  complex.structures![0].footprint = [...points, points[0]];
  for (const input of [large, multiple, complex]) {
    const result = estimateConfirmedRoof(property(), input, flatEnvironment());
    assert.equal(result.estimate.status, 'manual_assessment');
    assert.equal(result.estimate.priceLow, null);
    assert.match(result.estimate.message, /professional review/);
    assert.ok(result.estimate.roofAreaSqFt! > 0);
  }
  assert.equal(
    estimateConfirmedRoof(property(), flatSelection(), flatEnvironment(false, 1500)).estimate
      .priceLow,
    null,
  );
  assert.equal(
    estimateConfirmedRoof(property(), flatSelection(), flatEnvironment(false, 2500)).estimate
      .status,
    'completed',
  );
  for (const confidence of ['low', 'unavailable'] as const) {
    const result = estimateConfirmedRoof(
      { ...property(), confidence },
      flatSelection(),
      flatEnvironment(),
    );
    assert.equal(result.estimate.priceLow, null);
    assert.match(result.estimate.message, /needs to be verified/);
  }
});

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

test('an automatically suggested building remains unconfirmed and preserves separate match evidence through the real saved quote API', async () => {
  let lookups = 0;
  const matched: RoofProperty = {
    ...property(),
    footprint: outline,
    footprintSqFt: footprintAreaSqFt(outline),
    structures: selection().structures,
    propertyMatch: {
      status: 'matched',
      confidence: 'high',
      selectedCandidateId: 'fixture:main',
      addressPointId: 'synthetic-address-point',
      parcelId: 'synthetic-parcel',
      addressSource: {
        label: 'Synthetic exact address point',
        url: 'https://example.invalid/address',
      },
      parcelSource: { label: 'Synthetic exact parcel', url: 'https://example.invalid/parcel' },
      parcelOverlapRatio: 1,
      addressPointInside: true,
      addressPointDistanceMeters: 0,
      reasons: ['The exact synthetic address and parcel contain one primary structure.'],
    },
  };
  const service = createLeadService({
    db: database,
    env,
    locateProperty: async () => {
      lookups++;
      return matched;
    },
  });
  const { handlers, cookie, leadId } = await start(service);
  const response = await handlers.property(request('property', {}, cookie));
  assert.equal(response.status, 200);
  const snapshot = (await response.json()).estimation;
  assert.equal(snapshot.stage, 'property_located');
  assert.equal(snapshot.property.requiresConfirmation, true);
  assert.equal(snapshot.property.propertyMatch.confidence, 'high');
  assert.equal(snapshot.property.confidence, 'medium');
  assert.equal(snapshot.property.pitchRise, null);
  assert.equal(snapshot.property.roofAreaSqFt, null);
  assert.equal(snapshot.estimate, null);
  assert.deepEqual(snapshot.property.structures[0].footprint, outline);
  const unconfirmed = await handlers.estimate(
    request('estimate', { ...selection(), footprintConfirmed: false }, cookie),
  );
  assert.equal(unconfirmed.status, 400);
  assert.equal((await service.findLead(leadId))!.estimate, null);
  await handlers.property(request('property', {}, cookie));
  assert.equal(lookups, 1);

  const quoted = await handlers.estimate(request('estimate', selection('steep'), cookie));
  assert.equal(quoted.status, 200);
  const saved = (await service.findLead(leadId))!;
  assert.equal(saved.property!.propertyMatch!.status, 'matched');
  assert.equal(saved.property!.propertyMatch!.parcelId, 'synthetic-parcel');
  assert.equal(saved.property!.propertyMatch!.confidence, 'high');
  assert.equal(saved.estimate!.confidence, 'medium');
  assert.equal(saved.estimate!.pitchRise, 10);
  assert.deepEqual(saved.property!.structures![0].footprint, outline);
  const resumed = await handlers.session(
    new Request(`${env.SITE_URL}/api/estimator/session`, { headers: { cookie } }),
  );
  assert.equal(resumed.status, 200);
  assert.deepEqual(
    (await resumed.json()).estimation.property.propertyMatch,
    saved.property!.propertyMatch,
  );
  const queued = await database.query<{ payload: { lead: { property: RoofProperty } } }>(
    `SELECT payload FROM storm_leads.outbox WHERE lead_id=$1 AND event_name='roofing.estimate.completed' AND channel='crm'`,
    [leadId],
  );
  assert.equal(queued.rows[0].payload.lead.property.propertyMatch!.parcelId, 'synthetic-parcel');
  assert.equal(
    (await database.query('SELECT count(*) AS count FROM storm_leads.leads')).rows[0].count,
    1,
  );

  const changed = selection();
  changed.structures![0].footprint = rectangle(50, 40, 2);
  assert.equal((await handlers.estimate(request('estimate', changed, cookie))).status, 200);
  const adjusted = (await service.findLead(leadId))!;
  assert.equal(adjusted.property!.propertyMatch!.status, 'ambiguous');
  assert.equal(adjusted.property!.propertyMatch!.confidence, 'low');
  assert.equal(adjusted.property!.propertyMatch!.selectedCandidateId, undefined);
  assert.equal(adjusted.property!.propertyMatch!.parcelOverlapRatio, undefined);
  assert.match(adjusted.property!.propertyMatch!.reasons.join(' '), /changed the suggested roof/);
  assert.equal(adjusted.property!.propertyMatch!.parcelId, 'synthetic-parcel');
});

test('an explicit legacy recheck replaces a saved suggestion on the same lead and blocks stale pricing during lookup', async () => {
  const correctedRing = rectangle(45, 30);
  const corrected: RoofProperty = {
    ...property(),
    footprint: correctedRing,
    footprintSqFt: footprintAreaSqFt(correctedRing),
    candidates: [
      {
        ...property().candidates![0],
        id: 'fixture:correct',
        footprint: correctedRing,
        footprintSqFt: footprintAreaSqFt(correctedRing)!,
      },
    ],
    structures: [
      {
        id: 'correct',
        name: 'Main Roof',
        candidateId: 'fixture:correct',
        footprint: correctedRing,
        slope: 'medium',
      },
    ],
    propertyMatch: {
      status: 'matched',
      confidence: 'high',
      selectedCandidateId: 'fixture:correct',
      parcelId: 'synthetic-correct-parcel',
      reasons: ['Exact synthetic parcel and primary building.'],
    },
  };
  let lookups = 0;
  let entered!: () => void;
  let release!: () => void;
  const begun = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const service = createLeadService({
    db: database,
    env,
    locateProperty: async () => {
      lookups++;
      if (lookups === 1)
        return { ...property(), measurementMethod: 'confirmed-footprint-and-slope' };
      entered();
      await gate;
      return corrected;
    },
  });
  const { handlers, cookie, leadId } = await start(service);
  await handlers.property(request('property', {}, cookie));
  assert.equal((await handlers.estimate(request('estimate', selection(), cookie))).status, 200);
  const old = (await service.findLead(leadId))!;
  assert.equal(old.estimatorStatus, 'completed');
  assert.equal((await handlers.property(request('property', {}, cookie))).status, 200);
  assert.equal(lookups, 1);
  await database.query('UPDATE storm_leads.leads SET lead_status=$1 WHERE id=$2', [
    'contacted',
    leadId,
  ]);

  const recheck = handlers.property(request('property', { retry: true }, cookie));
  try {
    await begun;
    const pending = (await service.findLead(leadId))!;
    assert.equal(pending.estimate, null);
    assert.equal(pending.property, null);
    assert.equal(pending.email, 'map-test@example.invalid');
    const stale = await handlers.estimate(request('estimate', selection(), cookie));
    assert.equal(stale.status, 409);
    assert.match((await stale.json()).message, /lookup is still in progress/);
    assert.equal(
      (await handlers.property(request('property', { retry: true }, cookie))).status,
      409,
    );
  } finally {
    release();
  }
  const refreshed = await recheck;
  assert.equal(refreshed.status, 200);
  const found = (await refreshed.json()).estimation;
  assert.equal(found.leadId, leadId);
  assert.equal(found.stage, 'property_located');
  assert.equal(found.estimate, null);
  assert.equal(found.property.requiresConfirmation, true);
  assert.equal(found.property.propertyMatch.selectedCandidateId, 'fixture:correct');
  assert.equal((await service.findLead(leadId))!.status, 'contacted');
  const nextSelection = { ...selection(), structures: corrected.structures };
  assert.equal((await handlers.estimate(request('estimate', nextSelection, cookie))).status, 200);
  const saved = (await service.findLead(leadId))!;
  assert.ok(saved.estimate!.roofAreaSqFt! < old.estimate!.roofAreaSqFt!);
  assert.equal(saved.property!.propertyMatch!.selectedCandidateId, 'fixture:correct');
  await handlers.property(request('property', { retry: true }, cookie));
  assert.equal(lookups, 2);
  assert.deepEqual((await service.findLead(leadId))!.estimate, saved.estimate);
  const historical = await database.query<{
    payload: { lead: { estimate: { roofAreaSqFt: number } } };
  }>(
    `SELECT payload FROM storm_leads.outbox WHERE lead_id=$1 AND event_name='roofing.estimate.completed' AND channel='crm' ORDER BY event_sequence`,
    [leadId],
  );
  assert.equal(historical.rows[0].payload.lead.estimate.roofAreaSqFt, old.estimate!.roofAreaSqFt);
  assert.equal(
    (await database.query('SELECT count(*) AS count FROM storm_leads.leads')).rows[0].count,
    1,
  );
});

for (const status of ['selection_required', 'manual_assessment'] as const) {
  test(`an unsuccessful ${status} property match can retry on the same lead before a quote`, async () => {
    let lookups = 0;
    const matched: RoofProperty = {
      ...property(),
      measurementMethod: 'confirmed-footprint-and-slope',
      footprint: outline,
      footprintSqFt: footprintAreaSqFt(outline),
      structures: selection().structures,
      propertyMatch: {
        version: PROPERTY_MATCH_VERSION,
        status: 'matched',
        confidence: 'high',
        selectedCandidateId: 'fixture:main',
        reasons: [],
      },
    };
    const service = createLeadService({
      db: database,
      env,
      locateProperty: async () => {
        lookups++;
        return lookups === 1
          ? {
              ...property(),
              status,
              measurementMethod: 'confirmed-footprint-and-slope',
              propertyMatch: {
                status: 'unavailable',
                confidence: 'unavailable',
                reasons: ['Synthetic temporary source failure.'],
              },
            }
          : matched;
      },
    });
    const { handlers, cookie, leadId } = await start(service);
    await handlers.property(request('property', {}, cookie));
    await handlers.property(request('property', {}, cookie));
    assert.equal(lookups, 1);
    const refreshed = await handlers.property(request('property', { retry: true }, cookie));
    assert.equal(refreshed.status, 200);
    const next = (await refreshed.json()).estimation;
    assert.equal(next.leadId, leadId);
    assert.equal(next.stage, 'property_located');
    assert.equal(next.property.propertyMatch.version, PROPERTY_MATCH_VERSION);
    assert.equal(next.property.requiresConfirmation, true);
    assert.equal(next.estimate, null);
    assert.equal(lookups, 2);
    await handlers.estimate(request('estimate', selection(), cookie));
    const saved = (await service.findLead(leadId))!;
    assert.equal(saved.estimatorStatus, 'completed');
    await handlers.property(request('property', { retry: true }, cookie));
    assert.equal(lookups, 2);
    assert.deepEqual((await service.findLead(leadId))!.estimate, saved.estimate);
    assert.equal(
      (await database.query('SELECT count(*) AS count FROM storm_leads.leads')).rows[0].count,
      1,
    );
  });
}

test('the session API persists flat prices and later manual review on the same durable lead', async () => {
  const service = createLeadService({
    db: database,
    env: flatEnvironment(),
    locateProperty: async () => property(),
  });
  const { handlers, cookie, leadId } = await start(service);
  await handlers.property(request('property', {}, cookie));
  const completed = await handlers.estimate(request('estimate', flatSelection(), cookie));
  assert.equal(completed.status, 200);
  let lead = (await service.findLead(leadId))!;
  assert.equal(lead.estimatorStatus, 'completed');
  assert.equal(lead.estimate!.material, 'flat-roofing');
  assert.equal(lead.estimate!.priceLow, 12000);
  assert.equal(lead.estimate!.roofAreaSqFt, lead.estimate!.footprintSqFt);
  assert.match(lead.estimate!.assumptions.join(' '), /provisional preview/);
  const mixed = flatSelection();
  mixed.structures!.push({
    id: 'addition',
    name: 'Pitched addition',
    footprint: rectangle(20, 20, 100),
    slope: 'steep',
  });
  const reviewed = await handlers.estimate(request('estimate', mixed, cookie));
  assert.equal(reviewed.status, 200);
  const snapshot = (await reviewed.json()).estimation;
  assert.equal(snapshot.leadId, leadId);
  assert.equal(snapshot.stage, 'manual_assessment');
  lead = (await service.findLead(leadId))!;
  assert.equal(lead.email, 'map-test@example.invalid');
  assert.equal(lead.estimate!.priceLow, null);
  assert.equal(lead.estimate!.priceHigh, null);
  assert.equal(lead.property!.structures!.length, 2);
  assert.equal(
    (await database.query('SELECT count(*) AS count FROM storm_leads.leads')).rows[0].count,
    1,
  );
  const events = (
    await database.query(
      `SELECT event_name FROM storm_leads.outbox WHERE lead_id=$1 AND channel='crm' ORDER BY event_sequence`,
      [leadId],
    )
  ).rows.map((event) => event.event_name);
  assert.ok(events.includes('roofing.estimate.completed'));
  assert.ok(events.includes('roofing.estimate.manual_assessment'));
});

test('cached flat quotes honor runtime approval on resume and require approved recalculation for production', async () => {
  const preview = createLeadService({
    db: database,
    env: flatEnvironment(),
    locateProperty: async () => property(),
  });
  const submission = {
    name: 'Flat Resume Test',
    email: 'flat-resume@example.invalid',
    phone: '7135550127',
    address: {
      line1: '123 Example Street',
      city: 'Katy',
      state: 'TX' as const,
      postalCode: '77449',
    },
    consent: true as const,
    service: 'roofing-estimate',
    source: 'instant_estimate' as const,
    requestId: randomUUID(),
  };
  const { token, estimation: receipt } = await preview.startEstimator(submission);
  await preview.locateProperty(token);
  const savedPreview = await preview.completeEstimate(token, flatSelection());
  assert.equal(savedPreview.estimate!.pricingApproval, 'provisional');
  assert.equal((await preview.getSession(token))!.estimate!.priceLow, 12000);
  const stored = (await preview.findLead(receipt.leadId))!.estimate;
  const production = createLeadService({
    db: database,
    env: { ...flatEnvironment(), NODE_ENV: 'production', VERCEL_ENV: 'production' },
  });
  for (const restored of [
    (await production.getSession(token))!,
    (await production.startEstimator(submission)).estimation,
  ]) {
    assert.equal(restored.stage, 'manual_assessment');
    assert.equal(restored.estimate!.status, 'manual_assessment');
    assert.equal(restored.estimate!.priceLow, null);
    assert.equal(restored.estimate!.priceHigh, null);
    assert.ok(restored.property!.roofAreaSqFt! > 0);
  }
  assert.deepEqual((await preview.findLead(receipt.leadId))!.estimate, stored);
  const approvedProduction = createLeadService({
    db: database,
    env: { ...flatEnvironment(true), NODE_ENV: 'production', VERCEL_ENV: 'production' },
  });
  assert.equal((await approvedProduction.getSession(token))!.estimate!.priceLow, null);
  const legacy = { ...stored! };
  delete legacy.pricingApproval;
  await database.query('UPDATE storm_leads.leads SET estimate_result=$1::jsonb WHERE id=$2', [
    JSON.stringify(legacy),
    receipt.leadId,
  ]);
  assert.equal((await approvedProduction.getSession(token))!.estimate!.priceLow, null);
  assert.equal((await preview.getSession(token))!.estimate!.priceLow, null);
  const recalculated = await approvedProduction.completeEstimate(token, flatSelection());
  assert.equal(recalculated.stage, 'completed');
  assert.equal(recalculated.estimate!.pricingApproval, 'approved');
  assert.equal(recalculated.estimate!.priceLow, 12000);
  assert.equal((await approvedProduction.getSession(token))!.estimate!.priceLow, 12000);
  assert.equal((await production.getSession(token))!.estimate!.priceLow, null);
  const pitched = await approvedProduction.completeEstimate(token, selection());
  const resumedPitched = (await production.getSession(token))!;
  assert.equal(resumedPitched.stage, 'completed');
  assert.deepEqual(resumedPitched.estimate, pitched.estimate);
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
