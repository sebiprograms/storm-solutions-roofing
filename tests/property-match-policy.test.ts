import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EstimatorSnapshot, RoofProperty } from '../src/lib/estimator-contract';
import {
  PROPERTY_MATCH_VERSION,
  canRetryFailedPropertyMatch,
  isLegacyPublicProperty,
  shouldRefreshPropertyMatch,
} from '../src/lib/property-match-policy';

const property: RoofProperty = {
  status: 'selection_required',
  coordinates: { latitude: 29.75, longitude: -95.36 },
  footprintSqFt: null,
  footprint: null,
  roofAreaSqFt: null,
  pitchRise: null,
  confidence: 'medium',
  source: 'Synthetic public lookup',
  sourceUrl: null,
  attribution: [],
  assumptions: [],
  message: 'Select your property.',
  requiresConfirmation: true,
  measurementMethod: 'confirmed-footprint-and-slope',
  propertyMatch: { status: 'ambiguous', confidence: 'low', reasons: ['Synthetic lookup failure.'] },
};
const snapshot: EstimatorSnapshot = {
  leadId: 'synthetic-session',
  address: '123 Test St, Houston, TX 77001',
  expiresAt: '2026-12-08T12:00:00.000Z',
  stage: 'property_located',
  property,
  estimate: null,
};

test('failed unconfirmed matches can retry while measurements and saved quotes remain protected', () => {
  assert.equal(canRetryFailedPropertyMatch(property, false, false), true);
  assert.equal(
    canRetryFailedPropertyMatch({ ...property, status: 'manual_assessment' }, false, false),
    true,
  );
  assert.equal(canRetryFailedPropertyMatch(property, true, false), false);
  assert.equal(canRetryFailedPropertyMatch(property, false, true), false);
  for (const protectedProperty of [
    { ...property, confirmedOutline: true },
    { ...property, measurementMethod: 'licensed-roof-measurement' as const },
    {
      ...property,
      propertyMatch: { status: 'matched' as const, confidence: 'high' as const, reasons: [] },
    },
    { ...property, status: 'located' as const },
    {
      ...property,
      structures: [{ id: 'selected', name: 'Main Roof', footprint: [], slope: 'medium' as const }],
    },
  ])
    assert.equal(canRetryFailedPropertyMatch(protectedProperty, false, false), false);
});

test('only an unsuccessful older public matcher result refreshes automatically', () => {
  assert.equal(shouldRefreshPropertyMatch(snapshot), true);
  assert.equal(
    shouldRefreshPropertyMatch({
      ...snapshot,
      property: {
        ...property,
        propertyMatch: { ...property.propertyMatch!, version: PROPERTY_MATCH_VERSION },
      },
    }),
    false,
  );
  assert.equal(shouldRefreshPropertyMatch({ ...snapshot, stage: 'completed' }), false);
  assert.equal(shouldRefreshPropertyMatch({ ...snapshot, stage: 'manual_assessment' }), false);
  assert.equal(
    shouldRefreshPropertyMatch({ ...snapshot, property: { ...property, confirmedOutline: true } }),
    false,
  );
  assert.equal(
    shouldRefreshPropertyMatch({
      ...snapshot,
      property: {
        ...property,
        propertyMatch: { ...property.propertyMatch!, status: 'matched', confidence: 'high' },
      },
    }),
    false,
  );
  assert.equal(
    shouldRefreshPropertyMatch({
      ...snapshot,
      stage: 'manual_assessment',
      property: {
        ...property,
        status: 'manual_assessment',
      },
    }),
    true,
  );
  assert.equal(
    shouldRefreshPropertyMatch({
      ...snapshot,
      property: {
        ...property,
        status: 'manual_assessment',
        propertyMatch: undefined,
        measurementMethod: undefined,
      },
    }),
    false,
  );
});

test('legacy public quote rechecks remain explicit and exclude licensed measurements', () => {
  assert.equal(isLegacyPublicProperty({ ...property, propertyMatch: undefined }), true);
  assert.equal(isLegacyPublicProperty(property), false);
  assert.equal(
    isLegacyPublicProperty({
      ...property,
      propertyMatch: undefined,
      measurementMethod: 'licensed-roof-measurement',
    }),
    false,
  );
});
