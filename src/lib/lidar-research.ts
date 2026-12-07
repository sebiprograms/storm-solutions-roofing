import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import type { ValidatedAddress } from './address-search-contract';
import type { PropertyCoordinates, RoofProperty, RoofStructure } from './estimator-contract';
import type { LeadEnvironment } from './leads/types';
import type { LidarBinding, LidarResearchArtifact } from './lidar-contract';

/** This release has no production authorization. An environment variable cannot unlock it. */
export const LIDAR_PRODUCTION_APPROVED = false;
const MAX_ARTIFACT_BYTES = 128 * 1024;
const MAX_RUN_MS = 30_000;
const finiteArea = z.number().finite().nonnegative().max(600_000);
const text = z.string().max(500);
const artifactSchema = z
  .object({
    schemaVersion: z.literal(1),
    algorithmVersion: z.literal('ssr-lidar-planes-1'),
    researchOnly: z.literal(true),
    status: z.enum(['research_measurement', 'insufficient_data']),
    binding: z
      .object({
        propertyId: text,
        candidateId: text,
        parcelId: text,
        footprintSha256: z.string().regex(/^[a-f0-9]{64}$/),
      })
      .strict(),
    source: z
      .object({
        project: text,
        acquisitionStart: text,
        acquisitionEnd: text,
        url: text,
        horizontalCrs: text,
        verticalDatum: text,
        zUnits: text,
      })
      .strict(),
    diagnostics: z.record(z.string().max(100), z.unknown()),
    planes: z
      .array(
        z
          .object({
            id: text,
            projectedAreaSqFt: finiteArea,
            surfaceAreaSqFt: finiteArea,
            pitchRise: z.number().finite().min(0).max(30),
            pitchDegrees: z.number().finite().min(0).max(90),
            normal: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]),
            rmseMeters: z.number().finite().min(0).max(10),
            pointCount: z.number().int().min(0).max(2_000_000),
          })
          .strict(),
      )
      .max(32),
    measurement: z
      .object({
        horizontalAreaSqFt: finiteArea,
        surfaceAreaSqFt: finiteArea,
        areaWeightedPitchRise: z.number().finite().min(0).max(30),
      })
      .strict()
      .nullable(),
    limitations: z.array(text).max(40),
    rejectionReasons: z.array(text).max(40),
  })
  .strict();

export function lidarFootprintHash(footprint: PropertyCoordinates[]): string {
  const coordinates = footprint
    .map((point) => `[${point.longitude.toFixed(8)},${point.latitude.toFixed(8)}]`)
    .join(',');
  return createHash('sha256')
    .update(`{"coordinates":[[${coordinates}]],"type":"Polygon"}`)
    .digest('hex');
}

export type LidarResearchJob = {
  binding: LidarBinding;
  footprint: { type: 'Polygon'; coordinates: [number, number][][] };
  validatedAddress: { collectionId: string; archiveSha256: string; countyFips: number };
};

/** Requires agreement between a saved authoritative address, parcel and independent building. */
export function prepareLidarResearchJob(
  property: RoofProperty,
  validatedAddress: ValidatedAddress | undefined,
  propertyId: string,
): LidarResearchJob | null {
  const match = property.propertyMatch;
  if (
    !validatedAddress ||
    validatedAddress.conflictingLocations ||
    !/^[A-Za-z0-9._:-]{1,100}$/.test(propertyId) ||
    match?.status !== 'matched' ||
    match.confidence !== 'high' ||
    !match.parcelId ||
    !match.addressPointInside ||
    (match.parcelOverlapRatio ?? 0) < 0.9 ||
    !match.selectedCandidateId
  )
    return null;
  const candidate = property.candidates?.find((item) => item.id === match.selectedCandidateId);
  if (
    !candidate ||
    !candidate.sourceId ||
    !candidate.sourceUrl ||
    candidate.footprint.length < 4 ||
    candidate.footprint.length > 500 ||
    !property.footprint ||
    lidarFootprintHash(property.footprint) !== lidarFootprintHash(candidate.footprint)
  )
    return null;
  const ring = candidate.footprint;
  if (
    ring.some(
      (point) =>
        !Number.isFinite(point.latitude) ||
        !Number.isFinite(point.longitude) ||
        point.latitude < 28 ||
        point.latitude > 31 ||
        point.longitude < -97 ||
        point.longitude > -93,
    ) ||
    ring[0].latitude !== ring.at(-1)!.latitude ||
    ring[0].longitude !== ring.at(-1)!.longitude
  )
    return null;
  if (
    property.structures &&
    (property.structures.length !== 1 ||
      property.structures[0].candidateId !== candidate.id ||
      lidarFootprintHash(property.structures[0].footprint) !== lidarFootprintHash(ring))
  )
    return null;
  return {
    binding: {
      propertyId,
      candidateId: candidate.id,
      parcelId: match.parcelId,
      footprintSha256: lidarFootprintHash(ring),
    },
    footprint: {
      type: 'Polygon',
      coordinates: [ring.map((point) => [point.longitude, point.latitude])],
    },
    validatedAddress: {
      collectionId: validatedAddress.source.collectionId,
      archiveSha256: validatedAddress.source.archiveSha256,
      countyFips: validatedAddress.source.countyFips,
    },
  };
}

export function validateLidarArtifact(
  input: unknown,
  binding: LidarBinding,
): LidarResearchArtifact | null {
  try {
    if (Buffer.byteLength(JSON.stringify(input) ?? '') > MAX_ARTIFACT_BYTES) return null;
  } catch {
    return null;
  }
  const parsed = artifactSchema.safeParse(input);
  if (
    !parsed.success ||
    Object.keys(binding).some(
      (key) =>
        parsed.data.binding[key as keyof LidarBinding] !== binding[key as keyof LidarBinding],
    )
  )
    return null;
  const artifact = parsed.data;
  if (artifact.status === 'research_measurement') {
    if (!artifact.measurement || !artifact.planes.length || artifact.rejectionReasons.length)
      return null;
    const area = artifact.planes.reduce((sum, plane) => sum + plane.surfaceAreaSqFt, 0);
    const horizontal = artifact.planes.reduce((sum, plane) => sum + plane.projectedAreaSqFt, 0);
    if (
      Math.abs(area - artifact.measurement.surfaceAreaSqFt) > 1 ||
      Math.abs(horizontal - artifact.measurement.horizontalAreaSqFt) > 1 ||
      artifact.measurement.surfaceAreaSqFt < artifact.measurement.horizontalAreaSqFt ||
      artifact.measurement.horizontalAreaSqFt <= 0
    )
      return null;
    for (const plane of artifact.planes) {
      const factor = Math.sqrt(1 + (plane.pitchRise / 12) ** 2);
      if (Math.abs(plane.surfaceAreaSqFt - plane.projectedAreaSqFt * factor) > 1) return null;
    }
  } else if (artifact.measurement !== null) return null;
  return artifact;
}

/** Native geospatial work stays local until benchmark evidence and hosting limits are reviewed. */
async function runLocalResearch(
  job: LidarResearchJob,
  env: LeadEnvironment,
  budgetMs: number,
): Promise<unknown> {
  const python = env.ROOF_LIDAR_PYTHON;
  if (!python) throw new Error('Local research interpreter is unconfigured');
  const directory = await mkdtemp(path.join(tmpdir(), 'ssr-lidar-'));
  try {
    const requestFile = path.join(directory, 'request.json');
    const outputFile = path.join(directory, 'result.json');
    await writeFile(requestFile, JSON.stringify(job), { mode: 0o600 });
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        python,
        [
          path.resolve('scripts/lidar/roof_planes.py'),
          '--request',
          requestFile,
          '--output',
          outputFile,
          '--cache-dir',
          path.resolve('.local/lidar/cache'),
        ],
        { shell: false, stdio: 'ignore', signal: AbortSignal.timeout(budgetMs) },
      );
      child.once('error', reject);
      child.once('exit', (code) =>
        code === 0 ? resolve() : reject(new Error('LiDAR research worker unavailable')),
      );
    });
    if ((await stat(outputFile)).size > MAX_ARTIFACT_BYTES)
      throw new Error('LiDAR artifact is too large');
    const file = await readFile(outputFile);
    if (file.byteLength > MAX_ARTIFACT_BYTES) throw new Error('LiDAR artifact is too large');
    return JSON.parse(file.toString('utf8'));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function attachLidarResearch(
  property: RoofProperty,
  validatedAddress: ValidatedAddress | undefined,
  propertyId: string,
  env: LeadEnvironment,
  run?: (job: LidarResearchJob) => Promise<unknown>,
  remainingLeaseMs = MAX_RUN_MS,
): Promise<RoofProperty> {
  if (env.ROOF_LIDAR_MODE !== 'research' || env.NODE_ENV === 'production' || env.VERCEL)
    return property;
  const budgetMs = Math.min(MAX_RUN_MS, Math.floor(remainingLeaseMs));
  if (!Number.isFinite(budgetMs) || budgetMs < 1000) return property;
  const job = prepareLidarResearchJob(property, validatedAddress, propertyId);
  if (!job) return property;
  try {
    const artifact = validateLidarArtifact(
      await (run ? run(job) : runLocalResearch(job, env, budgetMs)),
      job.binding,
    );
    if (!artifact) throw new Error('Invalid research artifact');
    return {
      ...property,
      lidarResearch: { productionEligible: false, status: artifact.status, artifact },
    };
  } catch {
    return {
      ...property,
      lidarResearch: {
        productionEligible: false,
        status: 'unavailable',
        reason:
          'Local classified point-cloud processing was unavailable. Existing measurement remains in use.',
      },
    };
  }
}

/** An edited or different structure invalidates all attached point-cloud measurements. */
export function retainBoundLidarResearch(
  property: RoofProperty,
  structures: RoofStructure[],
): RoofProperty {
  const binding = property.lidarResearch?.artifact?.binding;
  if (
    !property.lidarResearch ||
    (binding &&
      structures.length === 1 &&
      structures[0].candidateId === binding.candidateId &&
      property.propertyMatch?.parcelId === binding.parcelId &&
      lidarFootprintHash(structures[0].footprint) === binding.footprintSha256)
  )
    return property;
  const copy = { ...property };
  delete copy.lidarResearch;
  return copy;
}
