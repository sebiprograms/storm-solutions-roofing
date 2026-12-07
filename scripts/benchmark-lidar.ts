import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { validateLidarArtifact } from '../src/lib/lidar-research';
import {
  buildRoofBenchmarkReport,
  validateRoofBenchmarkRecords,
  type RoofBenchmarkRecord,
} from '../src/lib/roof-benchmark';

const label = z.string().trim().min(1).max(120);
const manifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    references: z
      .array(
        z
          .object({
            propertyId: label.regex(/^[A-Za-z0-9._:-]+$/),
            artifactPath: z.string().min(1).max(500),
            split: z.enum(['calibration', 'validation']),
            roofType: label,
            region: label,
            complexity: label,
            verifiedAreaSqFt: z.number().finite().positive().max(600_000),
            verifiedAreaWeightedPitchRise: z.number().finite().min(0).max(30).optional(),
            verification: z
              .object({
                kind: z.literal('professional-roof-report'),
                reportId: label,
                provider: label,
                verifiedBy: label,
                reportDate: z.iso.date(),
                sameRoofScopeConfirmed: z.literal(true),
              })
              .strict(),
          })
          .strict(),
      )
      .min(1)
      .max(1000),
  })
  .strict();

async function readBounded(file: string, maxBytes: number) {
  const info = await stat(file);
  if (!info.isFile() || info.size > maxBytes) throw new Error('Input file exceeds its size limit.');
  return readFile(file, 'utf8');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    console.log(
      'Usage: npx tsx scripts/benchmark-lidar.ts <reference-manifest.json> --output <report.json>',
    );
    console.log(
      'References must come from reviewed professional reports of the same roof scope. See docs/lidar.md.',
    );
    return;
  }
  if (args.length !== 3 || args[1] !== '--output')
    throw new Error('Expected a reference manifest and --output path.');
  if (path.resolve(args[0]) === path.resolve(args[2]))
    throw new Error('Output must not overwrite the input.');
  const input = await readBounded(args[0], 1024 * 1024);
  const manifest = manifestSchema.parse(JSON.parse(input));
  // Validate every reference before processing, including rejected measurements.
  // Otherwise exclusion could conceal duplicate properties or split leakage.
  validateRoofBenchmarkRecords(
    manifest.references.map((reference) => ({
      propertyId: reference.propertyId,
      split: reference.split,
      roofType: reference.roofType,
      method: 'ssr-lidar-planes-1',
      provider: 'USGS TX_Houston_B24 / TxGIO',
      region: reference.region,
      complexity: reference.complexity,
      estimatedAreaSqFt: 0,
      verifiedAreaSqFt: reference.verifiedAreaSqFt,
    })),
  );
  const measured: RoofBenchmarkRecord[] = [];
  const attempts = [];
  const pitchErrors: { split: 'calibration' | 'validation'; error: number }[] = [];
  for (const reference of manifest.references) {
    const filename = path.resolve(path.dirname(path.resolve(args[0])), reference.artifactPath);
    if (filename === path.resolve(args[2]))
      throw new Error('Output must not overwrite an artifact.');
    const raw = JSON.parse(await readBounded(filename, 128 * 1024));
    if (raw?.binding?.propertyId !== reference.propertyId)
      throw new Error('Reference property does not match its artifact.');
    const artifact = validateLidarArtifact(raw, raw.binding);
    if (!artifact) throw new Error('Invalid or inconsistent research artifact.');
    attempts.push({
      propertyId: reference.propertyId,
      split: reference.split,
      status: artifact.status,
      reportId: reference.verification.reportId,
      provider: reference.verification.provider,
      reportDate: reference.verification.reportDate,
      verifiedBy: reference.verification.verifiedBy,
      source: artifact.source,
      binding: artifact.binding,
      diagnostics: artifact.diagnostics,
      rejectionReasons: artifact.rejectionReasons,
      ...(reference.verifiedAreaWeightedPitchRise === undefined || !artifact.measurement
        ? {}
        : {
            estimatedAreaWeightedPitchRise: artifact.measurement.areaWeightedPitchRise,
            verifiedAreaWeightedPitchRise: reference.verifiedAreaWeightedPitchRise,
          }),
    });
    if (artifact.status !== 'research_measurement' || !artifact.measurement) continue;
    if (reference.verifiedAreaWeightedPitchRise !== undefined)
      pitchErrors.push({
        split: reference.split,
        error: Math.abs(
          artifact.measurement.areaWeightedPitchRise - reference.verifiedAreaWeightedPitchRise,
        ),
      });
    measured.push({
      propertyId: reference.propertyId,
      split: reference.split,
      roofType: reference.roofType,
      method: artifact.algorithmVersion,
      provider: 'USGS TX_Houston_B24 / TxGIO',
      region: reference.region,
      complexity: reference.complexity,
      estimatedAreaSqFt: artifact.measurement.surfaceAreaSqFt,
      verifiedAreaSqFt: reference.verifiedAreaSqFt,
    });
  }
  const pitchMetrics = (split: 'calibration' | 'validation') => {
    const errors = pitchErrors.filter((row) => row.split === split).map((row) => row.error);
    return {
      comparableProperties: errors.length,
      meanAbsoluteErrorRisePer12: errors.length
        ? errors.reduce((sum, error) => sum + error, 0) / errors.length
        : null,
      maxAbsoluteErrorRisePer12: errors.length ? Math.max(...errors) : null,
    };
  };
  const report = {
    schemaVersion: 1,
    productionApproved: false,
    algorithmVersion: 'ssr-lidar-planes-1',
    referenceManifestSha256: createHash('sha256').update(input).digest('hex'),
    attemptedProperties: attempts.length,
    acceptedResearchMeasurements: measured.length,
    rejectedResearchMeasurements: attempts.length - measured.length,
    metrics: buildRoofBenchmarkReport(measured),
    pitchComparison: {
      calibration: pitchMetrics('calibration'),
      validation: pitchMetrics('validation'),
      note: 'Only like-for-like area-weighted pitch references are compared; a single reported roof pitch does not establish this value for a multi-plane roof.',
    },
    attempts,
    limitations: [
      'Professional provenance fields are supplied by the operator and require human review of the original reports.',
      'Compare the same roof scope, including attached/detached structures and perimeter assumptions.',
      'Rejections are reported separately; accepted-only error metrics do not describe all properties.',
      'No benchmark output automatically enables production. Review held-out errors, rejection rates, cohorts and roof changes before any approval.',
    ],
  };
  await mkdir(path.dirname(path.resolve(args[2])), { recursive: true, mode: 0o700 });
  await writeFile(args[2], JSON.stringify(report, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  console.log(
    `Research report written for ${attempts.length} properties; production remains disabled.`,
  );
}

main().catch((error: unknown) => {
  console.error(
    error instanceof z.ZodError
      ? 'Invalid professional reference manifest; see docs/lidar.md.'
      : error instanceof Error
        ? error.message
        : 'Unable to benchmark LiDAR measurements.',
  );
  process.exitCode = 1;
});
