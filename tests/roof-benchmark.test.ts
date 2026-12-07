import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildRoofBenchmarkReport,
  parseRoofBenchmarkInput,
  roofBenchmarkFields,
  RoofBenchmarkInputError,
  type RoofBenchmarkRecord,
} from '../src/lib/roof-benchmark';

// Arithmetic fixtures only; these are not verified measurements of real roofs.
const record = (overrides: Partial<RoofBenchmarkRecord> = {}): RoofBenchmarkRecord => ({
  propertyId: 'opaque-reference-a',
  split: 'calibration',
  roofType: 'gable',
  method: 'confirmed-footprint-and-slope',
  provider: 'public-lidar-outline',
  region: 'Houston',
  complexity: 'simple',
  estimatedAreaSqFt: 1100,
  verifiedAreaSqFt: 1000,
  ...overrides,
});

test('benchmark metrics use area errors with correct units and independent held-out splits', () => {
  const report = buildRoofBenchmarkReport([
    record(),
    record({ propertyId: 'b', estimatedAreaSqFt: 1800, verifiedAreaSqFt: 2000 }),
    record({ propertyId: 'c', estimatedAreaSqFt: 1050 }),
    record({
      propertyId: 'd',
      split: 'validation',
      estimatedAreaSqFt: 5000,
      verifiedAreaSqFt: 4000,
    }),
    record({ propertyId: 'e', split: 'validation', estimatedAreaSqFt: 1000 }),
  ]);
  assert.equal(report.recordCount, 5);
  assert.equal(report.uniqueProperties, 5);
  assert.deepEqual(report.calibration?.overall, {
    count: 3,
    uniqueProperties: 3,
    mapePercent: 8.333333,
    medianApePercent: 10,
    rmseSqFt: 132.287566,
    maxApePercent: 10,
    meanSignedErrorSqFt: -16.666667,
    meanSignedPercentageError: 1.666667,
    percentWithin5: 33.333333,
    percentWithin10: 100,
    percentWithin15: 100,
  });
  assert.equal(report.validation?.overall.count, 2);
  assert.equal(report.validation?.overall.mapePercent, 12.5);
  assert.equal(report.validation?.overall.medianApePercent, 12.5);
  assert.equal(report.validation?.overall.rmseSqFt, 707.106781);
  assert.equal(report.validation?.overall.percentWithin15, 50);
  assert.equal('overall' in report, false);
});

test('thresholds are inclusive and signed bias distinguishes overestimation from underestimation', () => {
  const rows = [5, 10, 15, 20].map((error, index) =>
    record({ propertyId: `roof-${index}`, estimatedAreaSqFt: 1000 - error * 10 }),
  );
  const metrics = buildRoofBenchmarkReport(rows).calibration!.overall;
  assert.equal(metrics.percentWithin5, 25);
  assert.equal(metrics.percentWithin10, 50);
  assert.equal(metrics.percentWithin15, 75);
  assert.equal(metrics.meanSignedErrorSqFt, -125);
  assert.equal(metrics.meanSignedPercentageError, -12.5);
});

test('same roof across different methods is counted explicitly and grouped without leaking IDs', () => {
  const report = buildRoofBenchmarkReport([
    record(),
    record({ method: 'roof-plane-reconstruction', provider: 'other-public-data', roofType: 'hip' }),
  ]);
  assert.equal(report.calibration!.overall.count, 2);
  assert.equal(report.calibration!.overall.uniqueProperties, 1);
  assert.equal(report.calibration!.byMethod.length, 2);
  assert.equal(report.calibration!.byProvider.length, 2);
  assert.equal(report.calibration!.byRoofType.length, 2);
  assert.equal(report.calibration!.byRegion.length, 1);
  assert.equal(report.calibration!.cohorts.length, 2);
  assert.equal(JSON.stringify(report).includes('opaque-reference-a'), false);
});

test('cross-split property leakage, duplicate observations and conflicting ground truth reject', () => {
  for (const rows of [
    [record(), record({ split: 'validation', method: 'different' })],
    [record(), record()],
    [record(), record({ method: 'different', verifiedAreaSqFt: 999 })],
  ])
    assert.throws(() => buildRoofBenchmarkReport(rows), RoofBenchmarkInputError);
});

test('property-size cohorts use verified area at every boundary and remain split independently', () => {
  const areas = [1999.999, 2000, 4999.999, 5000, 9999.999, 10000];
  const report = buildRoofBenchmarkReport([
    ...areas.map((verifiedAreaSqFt, index) =>
      record({
        propertyId: `size-${index}`,
        verifiedAreaSqFt,
        // Deliberately crosses size boundaries: grouping must use the reference.
        estimatedAreaSqFt: index === 0 ? 20000 : 100,
      }),
    ),
    record({
      propertyId: 'held-out-size',
      split: 'validation',
      verifiedAreaSqFt: 2000,
      estimatedAreaSqFt: 10000,
    }),
  ]);
  assert.deepEqual(
    report.calibration!.byPropertySize.map(({ label, count }) => ({ label, count })),
    [
      { label: '<2000 sq ft', count: 1 },
      { label: '2000–<5000 sq ft', count: 2 },
      { label: '5000–<10000 sq ft', count: 2 },
      { label: '>=10000 sq ft', count: 1 },
    ],
  );
  assert.equal(report.calibration!.cohorts.length, 4);
  assert.deepEqual(
    report.calibration!.cohorts.map(({ propertySize, count }) => [propertySize, count]).sort(),
    report.calibration!.byPropertySize.map(({ label, count }) => [label, count]).sort(),
  );
  assert.equal(report.validation!.byPropertySize.length, 1);
  assert.equal(report.validation!.byPropertySize[0].label, '2000–<5000 sq ft');
  assert.equal(report.validation!.byPropertySize[0].count, 1);
  assert.equal(report.validation!.byPropertySize[0].mapePercent, 400);
});

test('JSON and RFC-style CSV input agree, including quoted commas and escaped quotes', () => {
  const row = record({ roofType: 'hip, cross-gable', provider: 'public "outline"' });
  const csv =
    '\uFEFF' +
    roofBenchmarkFields.join(',') +
    '\r\n' +
    roofBenchmarkFields.map((field) => `"${String(row[field]).replaceAll('"', '""')}"`).join(',') +
    '\r\n';
  assert.deepEqual(parseRoofBenchmarkInput(csv, 'csv'), [row]);
  assert.deepEqual(parseRoofBenchmarkInput(JSON.stringify([row]), 'json'), [row]);
  assert.deepEqual(
    buildRoofBenchmarkReport(parseRoofBenchmarkInput(csv, 'csv')),
    buildRoofBenchmarkReport([row]),
  );
});

test('invalid data never produce NaN metrics or expose raw contact values in an error', () => {
  for (const row of [
    record({ verifiedAreaSqFt: 0 }),
    record({ estimatedAreaSqFt: -1 }),
    record({ estimatedAreaSqFt: Number.NaN }),
    record({ verifiedAreaSqFt: Number.POSITIVE_INFINITY }),
    { ...record(), email: 'private@example.test' },
    record({ propertyId: 'private@example.test' }),
  ])
    assert.throws(
      () => buildRoofBenchmarkReport([row]),
      (error: unknown) =>
        error instanceof RoofBenchmarkInputError && !error.message.includes('private@example.test'),
    );
  for (const csv of [
    'propertyId,estimatedAreaSqFt\na,100',
    roofBenchmarkFields.join(',') + '\na,"unclosed',
    roofBenchmarkFields.join(',') + '\n"a"junk,calibration,gable,m,p,r,c,100,100',
  ])
    assert.throws(() => parseRoofBenchmarkInput(csv, 'csv'), RoofBenchmarkInputError);
  assert.throws(() => parseRoofBenchmarkInput('[private@example.test', 'json'), /Malformed/);
});

test('empty inputs disclose missing evidence and never manufacture accuracy results', () => {
  const report = buildRoofBenchmarkReport([]);
  assert.equal(report.recordCount, 0);
  assert.equal(report.calibration, null);
  assert.equal(report.validation, null);
  assert.match(report.notes.join(' '), /No verified records/);
  assert.deepEqual(parseRoofBenchmarkInput(roofBenchmarkFields.join(',') + '\n', 'csv'), []);
});

test('CSV blank area is invalid and an explicit zero estimate remains a 100% error', () => {
  const row = record({ estimatedAreaSqFt: 0 });
  assert.equal(buildRoofBenchmarkReport([row]).calibration?.overall.mapePercent, 100);
  const values = roofBenchmarkFields.map((field) => String(row[field]));
  values[roofBenchmarkFields.indexOf('estimatedAreaSqFt')] = '';
  assert.throws(
    () => parseRoofBenchmarkInput(roofBenchmarkFields.join(',') + '\n' + values.join(','), 'csv'),
    /estimatedAreaSqFt/,
  );
});
