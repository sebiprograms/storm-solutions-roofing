import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { ValidatedAddress } from '../src/lib/address-search-contract';
import type { RoofProperty, RoofStructure } from '../src/lib/estimator-contract';
import { createPGliteLeadDatabase } from '../src/lib/leads/database';
import { createLeadService } from '../src/lib/leads/service';
import type { LidarResearchArtifact } from '../src/lib/lidar-contract';
import {
  attachLidarResearch,
  lidarFootprintHash,
  LIDAR_PRODUCTION_APPROVED,
  prepareLidarResearchJob,
  retainBoundLidarResearch,
  validateLidarArtifact,
} from '../src/lib/lidar-research';

const footprint = [
  { latitude: 29.76, longitude: -95.36 },
  { latitude: 29.76, longitude: -95.35985 },
  { latitude: 29.76012, longitude: -95.35985 },
  { latitude: 29.76012, longitude: -95.36 },
  { latitude: 29.76, longitude: -95.36 },
];
const address: ValidatedAddress = {
  id: 'synthetic-reference',
  label: '123 Test Street, Houston, TX 77001',
  line1: '123 Test Street',
  city: 'Houston',
  state: 'TX',
  postalCode: '77001',
  county: 'Harris',
  coordinates: footprint[0],
  conflictingLocations: false,
  source: {
    collectionId: 'fixture',
    releaseYear: 2026,
    countyFips: 48201,
    archiveSha256: 'a'.repeat(64),
    sourceOrdinal: 1,
    dateAcquired: '2026-03-18',
    dateUpdatedRaw: '',
    sourceName: 'Synthetic address fixture',
    sourceUrl: 'https://example.invalid/address',
  },
};
const structure: RoofStructure = {
  id: 'main',
  name: 'Main roof',
  footprint,
  candidateId: 'fixture:1',
  slope: 'medium',
};
const property: RoofProperty = {
  status: 'selection_required',
  coordinates: footprint[0],
  footprint,
  footprintSqFt: 1850,
  roofAreaSqFt: null,
  pitchRise: null,
  confidence: 'medium',
  source: 'Synthetic independent footprint',
  sourceUrl: 'https://example.invalid/footprints',
  attribution: [],
  assumptions: [],
  message: 'Confirm',
  requiresConfirmation: true,
  structures: [structure],
  candidates: [
    {
      id: 'fixture:1',
      coordinates: footprint[0],
      footprint,
      footprintSqFt: 1850,
      sourceId: 'fixture',
      sourceUrl: 'https://example.invalid/footprints',
    },
  ],
  propertyMatch: {
    status: 'matched',
    confidence: 'high',
    selectedCandidateId: 'fixture:1',
    parcelId: 'synthetic-parcel',
    addressPointInside: true,
    parcelOverlapRatio: 1,
    reasons: [],
  },
};
function artifact(propertyId = 'test-property'): LidarResearchArtifact {
  return {
    schemaVersion: 1,
    algorithmVersion: 'ssr-lidar-planes-1',
    researchOnly: true,
    status: 'research_measurement',
    binding: {
      propertyId,
      candidateId: 'fixture:1',
      parcelId: 'synthetic-parcel',
      footprintSha256: lidarFootprintHash(footprint),
    },
    source: {
      project: 'Synthetic point cloud',
      acquisitionStart: '2024-01-31',
      acquisitionEnd: '2024-03-29',
      url: 'https://example.invalid/synthetic.laz',
      horizontalCrs: 'EPSG:6344',
      verticalDatum: 'NAVD88 (GEOID18)',
      zUnits: 'metre',
    },
    diagnostics: { synthetic: true, coverageRatio: 1 },
    planes: [
      {
        id: 'plane-1',
        projectedAreaSqFt: 1000,
        surfaceAreaSqFt: 1250,
        pitchRise: 9,
        pitchDegrees: 36.86989765,
        normal: [-0.6, 0, 0.8],
        rmseMeters: 0.03,
        pointCount: 4000,
      },
    ],
    measurement: { horizontalAreaSqFt: 1000, surfaceAreaSqFt: 1250, areaWeightedPitchRise: 9 },
    limitations: ['Synthetic fixture is not benchmark evidence.'],
    rejectionReasons: [],
  };
}

test('research jobs require a validated, unambiguous address and independently matched parcel/building', () => {
  assert.ok(prepareLidarResearchJob(property, address, 'test-property'));
  assert.equal(prepareLidarResearchJob(property, undefined, 'test-property'), null);
  assert.equal(
    prepareLidarResearchJob(property, { ...address, conflictingLocations: true }, 'test-property'),
    null,
  );
  assert.equal(
    prepareLidarResearchJob({ ...property, propertyMatch: undefined }, address, 'test-property'),
    null,
  );
  assert.equal(
    prepareLidarResearchJob(
      { ...property, propertyMatch: { ...property.propertyMatch!, parcelOverlapRatio: 0.4 } },
      address,
      'test-property',
    ),
    null,
  );
  assert.equal(
    prepareLidarResearchJob(
      { ...property, structures: [{ ...structure, footprint: [...footprint].reverse() }] },
      address,
      'test-property',
    ),
    null,
  );
});

test('artifacts bind property, parcel, independent geometry and analytic per-plane surface totals', () => {
  const valid = artifact();
  assert.deepEqual(validateLidarArtifact(valid, valid.binding), valid);
  for (const key of ['propertyId', 'candidateId', 'parcelId', 'footprintSha256'] as const) {
    assert.equal(validateLidarArtifact(valid, { ...valid.binding, [key]: 'changed' }), null);
  }
  assert.equal(validateLidarArtifact({ ...valid, researchOnly: false }, valid.binding), null);
  assert.equal(
    validateLidarArtifact(
      { ...valid, measurement: { ...valid.measurement!, surfaceAreaSqFt: 1800 } },
      valid.binding,
    ),
    null,
  );
  assert.equal(
    validateLidarArtifact(
      { ...valid, planes: [{ ...valid.planes[0], pitchRise: 3 }] },
      valid.binding,
    ),
    null,
  );
  assert.equal(
    validateLidarArtifact({ ...valid, diagnostics: { large: 'x'.repeat(140_000) } }, valid.binding),
    null,
  );
});

test('production and Vercel cannot execute LiDAR research even when explicitly enabled', async () => {
  assert.equal(LIDAR_PRODUCTION_APPROVED, false);
  for (const env of [{ NODE_ENV: 'production' }, { NODE_ENV: 'development', VERCEL: '1' }, {}]) {
    let called = false;
    const actual = await attachLidarResearch(
      property,
      address,
      'test-property',
      {
        ...env,
        ROOF_LIDAR_MODE: env.NODE_ENV ? 'research' : 'disabled',
      },
      async () => {
        called = true;
        return artifact();
      },
    );
    assert.equal(called, false);
    assert.equal(actual, property);
  }
});

test('local research records diagnostics without changing area, pitch, confidence or assumptions', async () => {
  const expired = await attachLidarResearch(
    property,
    address,
    'test-property',
    { NODE_ENV: 'test', ROOF_LIDAR_MODE: 'research' },
    async () => {
      throw new Error('An expired lease must not start work');
    },
    0,
  );
  assert.equal(expired, property);
  const measured = await attachLidarResearch(
    property,
    address,
    'test-property',
    { NODE_ENV: 'test', ROOF_LIDAR_MODE: 'research' },
    async () => artifact(),
  );
  const { lidarResearch, ...original } = measured;
  assert.deepEqual(original, property);
  assert.equal(lidarResearch?.productionEligible, false);
  assert.equal(lidarResearch?.status, 'research_measurement');
  assert.equal(retainBoundLidarResearch(measured, [structure]), measured);
  assert.equal(
    retainBoundLidarResearch(measured, [{ ...structure, candidateId: 'neighbor' }]).lidarResearch,
    undefined,
  );
  const unavailable = await attachLidarResearch(
    property,
    address,
    'test-property',
    { NODE_ENV: 'test', ROOF_LIDAR_MODE: 'research' },
    async () => {
      throw new Error('No coverage');
    },
  );
  assert.equal(unavailable.lidarResearch?.status, 'unavailable');
  assert.equal(unavailable.roofAreaSqFt, null);
});

test('saved-lead lookup persists research internally and keeps customer snapshots and fallback quotes unchanged', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    const measured: RoofProperty = {
      ...property,
      lidarResearch: {
        productionEligible: false,
        status: 'research_measurement',
        artifact: artifact(),
      },
    };
    const service = createLeadService({
      db,
      env: { NODE_ENV: 'test' },
      locateProperty: async () => measured,
    });
    const session = await service.startEstimator({
      name: 'Synthetic owner',
      email: 'lidar@example.invalid',
      phone: '7135550111',
      address: {
        line1: address.line1,
        city: address.city,
        state: 'TX',
        postalCode: address.postalCode,
      },
      service: 'roofing-estimate',
      source: 'instant_estimate',
      consent: true,
      requestId: randomUUID(),
    });
    const located = await service.locateProperty(session.token);
    assert.equal(located.property?.lidarResearch, undefined);
    const saved = await service.findLead(located.leadId);
    assert.deepEqual(saved?.property?.lidarResearch, measured.lidarResearch);
    const completed = await service.completeEstimate(session.token, {
      material: 'asphalt-shingles',
      footprintConfirmed: true,
      structures: [structure],
    });
    assert.equal(completed.property?.measurementMethod, 'confirmed-footprint-and-slope');
    assert.equal(completed.estimate?.measurementMethod, 'Roof outline with selected slope');
    assert.notEqual(completed.estimate?.roofAreaSqFt, 1250);
    assert.equal(completed.property?.lidarResearch, undefined);
    assert.ok((await db.query('SELECT id FROM storm_leads.outbox')).rows.length >= 4);
  } finally {
    await db.close();
  }
});
