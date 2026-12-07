import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createPostgresLeadDatabase, type LeadDatabase } from '../../src/lib/leads/database';
import { migrateAddressDatabase } from '../../src/lib/address-schema';
import { normalizeStreetSearch } from '../../src/lib/address-normalization';

const countyFips = z.union([
  z.literal(48039),
  z.literal(48071),
  z.literal(48157),
  z.literal(48167),
  z.literal(48201),
  z.literal(48291),
  z.literal(48339),
  z.literal(48473),
]);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const manifestSchema = z
  .object({
    formatVersion: z.literal(1),
    collectionId: z.string().uuid(),
    coordinateSystem: z.literal('EPSG:4326'),
    coordinateScale: z.literal(10_000_000),
    groupsFile: z.literal('groups.jsonl'),
    groupsSha256: hash,
    groupsBytes: z.number().int().positive(),
    collectionMetadata: z
      .object({
        acquisition_date: z.string(),
        publication_date: z.string(),
        license_abbreviation: z.string(),
      })
      .passthrough(),
    counties: z
      .array(
        z
          .object({
            countyFips,
            county: z.string(),
            archiveSha256: hash,
            sourceUrl: z.string().url(),
            compressedBytes: z.number().int().positive(),
            uncompressedBytes: z.number().int().positive(),
            counters: z
              .object({
                sourceRows: z.number().int(),
                acceptedPoints: z.number().int(),
                rejectedRows: z.number().int(),
              })
              .passthrough(),
          })
          .passthrough(),
      )
      .min(1)
      .max(8),
    sourceGroups: z.array(
      z.object({
        key: z.number().int().nonnegative(),
        countyFips,
        source: z.string(),
        dateAcquired: z
          .string()
          .nullable()
          .transform((value) => value ?? ''),
        dateUpdatedRaw: z.string(),
      }),
    ),
  })
  .passthrough();
const groupSchema = z
  .object({
    countyFips,
    street: z.string().min(1).max(200),
    streetBase: z.string().max(200),
    city: z.string().min(2).max(100),
    postalCode: z.string().regex(/^\d{5}$/),
    numbers: z.array(z.number().int().positive().max(999999999)).min(1),
    latitudesE7: z.array(z.number().int().min(280000000).max(320000000)),
    longitudesE7: z.array(z.number().int().min(-980000000).max(-930000000)),
    sourceKeys: z.array(z.number().int().nonnegative()),
    sourceRows: z.array(z.number().int().positive()),
    extras: z.array(z.string().max(1000)),
    duplicateRefs: z
      .record(
        z.string(),
        z.array(z.tuple([z.number().int().nonnegative(), z.number().int().positive()])),
      )
      .optional(),
  })
  .refine(
    (g) =>
      [g.latitudesE7, g.longitudesE7, g.sourceKeys, g.sourceRows, g.extras].every(
        (v) => v.length === g.numbers.length,
      ),
    'Unaligned point arrays',
  );
type Group = z.infer<typeof groupSchema>;
type Manifest = z.infer<typeof manifestSchema>;

export function parsePreparedManifest(value: unknown) {
  return manifestSchema.parse(value);
}

/** Retain conflicting source decompositions rather than overwriting a street group. */
export function mergeStreetGroups(groups: Group[]) {
  const merged = new Map<string, Group>();
  let mergedGroups = 0;
  for (const group of groups) {
    const key = JSON.stringify([group.countyFips, group.street, group.city, group.postalCode]);
    const previous = merged.get(key);
    if (!previous) {
      merged.set(key, group);
      continue;
    }
    mergedGroups++;
    const offset = previous.numbers.length;
    for (const field of [
      'numbers',
      'latitudesE7',
      'longitudesE7',
      'sourceKeys',
      'sourceRows',
      'extras',
    ] as const)
      previous[field].push(...(group[field] as never[]));
    for (const [ordinal, refs] of Object.entries(group.duplicateRefs ?? {})) {
      previous.duplicateRefs ??= {};
      previous.duplicateRefs[String(Number(ordinal) + offset)] = refs;
    }
    if (group.streetBase.length > previous.streetBase.length)
      previous.streetBase = group.streetBase;
  }
  return { groups: [...merged.values()], mergedGroups };
}

async function* countyGroups(filename: string) {
  const lines = createInterface({ input: createReadStream(filename), crlfDelay: Infinity });
  let current: Group[] = [];
  let fips = 0;
  const visited = new Set<number>();
  for await (const line of lines) {
    if (line.length > 4_000_000) throw new Error('Unexpected oversized source group.');
    const group = groupSchema.parse(JSON.parse(line));
    if (fips && group.countyFips !== fips) {
      visited.add(fips);
      yield { fips, ...mergeStreetGroups(current) };
      current = [];
      if (visited.has(group.countyFips)) throw new Error('County groups must be contiguous.');
    }
    current.push(group);
    fips = group.countyFips;
  }
  if (current.length) yield { fips, ...mergeStreetGroups(current) };
}

export async function addressStorage(database: LeadDatabase) {
  return (
    await database.query<{ database_bytes: string; address_bytes: string }>(`SELECT
    pg_database_size(current_database())::text AS database_bytes,
    coalesce((SELECT sum(pg_total_relation_size(c.oid)) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='storm_addresses' AND c.relkind IN ('r','m')),0)::text AS address_bytes`)
  ).rows[0];
}

async function writeCounty(
  database: LeadDatabase,
  manifest: Manifest,
  fips: number,
  groups: Group[],
  rights: string,
) {
  const county = manifest.counties.find((c) => c.countyFips === fips);
  if (!county) throw new Error('Group county missing from manifest.');
  return database.transaction(async (db) => {
    await db.query(
      `SELECT pg_advisory_xact_lock(187426, $1),set_config('statement_timeout','30s',true)`,
      [fips],
    );
    const existing = await db.query(
      `SELECT c.id FROM storm_addresses.active_counties a JOIN storm_addresses.county_files c ON c.id=a.county_file_id
      WHERE a.county_fips=$1 AND c.sha256=$2`,
      [fips, county.archiveSha256],
    );
    if (existing.rows.length) return { county: county.county, skipped: true };
    const release = (
      await db.query<{ id: number }>(
        `INSERT INTO storm_addresses.releases(collection_id,release_year,acquisition_date,published_date,license,metadata,license_cleared)
      VALUES($1,$2,$3,$4,$5,$6::jsonb,true) ON CONFLICT(collection_id) DO UPDATE SET metadata=EXCLUDED.metadata,license_cleared=true RETURNING id`,
        [
          manifest.collectionId,
          Number(manifest.collectionMetadata.acquisition_date.slice(0, 4)),
          manifest.collectionMetadata.acquisition_date,
          manifest.collectionMetadata.publication_date,
          manifest.collectionMetadata.license_abbreviation,
          JSON.stringify({ catalog: manifest.collectionMetadata, rightsConfirmation: rights }),
        ],
      )
    ).rows[0];
    const countyFile = (
      await db.query<{ id: number }>(
        `INSERT INTO storm_addresses.county_files(release_id,county_fips,county_name,sha256,source_url,compressed_bytes,uncompressed_bytes,raw_records,indexed_records,rejected_records,metadata)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
      ON CONFLICT(release_id,county_fips,sha256) DO UPDATE SET indexed_records=EXCLUDED.indexed_records RETURNING id`,
        [
          release.id,
          fips,
          county.county,
          county.archiveSha256,
          county.sourceUrl,
          county.compressedBytes,
          county.uncompressedBytes,
          county.counters.sourceRows,
          groups.reduce((sum, g) => sum + g.numbers.length, 0),
          county.counters.rejectedRows,
          JSON.stringify(county),
        ],
      )
    ).rows[0];
    const sources = manifest.sourceGroups.filter((s) => s.countyFips === fips);
    const sourceIds = new Map<number, number>();
    for (let start = 0; start < sources.length; start += 1000) {
      const batch = sources.slice(start, start + 1000);
      const rows = await db.query<{
        id: number;
        source_name: string;
        date_acquired: string;
        date_updated_raw: string;
      }>(
        `INSERT INTO storm_addresses.source_metadata(county_file_id,source_name,date_acquired,date_updated_raw)
        SELECT $1,x.source,x."dateAcquired",x."dateUpdatedRaw" FROM jsonb_to_recordset($2::jsonb) AS x(source text,"dateAcquired" text,"dateUpdatedRaw" text)
        ON CONFLICT(county_file_id,source_name,date_acquired,date_updated_raw) DO UPDATE SET source_name=EXCLUDED.source_name RETURNING id,source_name,date_acquired,date_updated_raw`,
        [countyFile.id, JSON.stringify(batch)],
      );
      const byValue = new Map(
        rows.rows.map((r) => [
          JSON.stringify([r.source_name, r.date_acquired, r.date_updated_raw]),
          r.id,
        ]),
      );
      for (const source of batch)
        sourceIds.set(
          source.key,
          byValue.get(JSON.stringify([source.source, source.dateAcquired, source.dateUpdatedRaw]))!,
        );
    }
    const groupDefinition = `county_fips integer,display_name text,base_name text,search_name text,search_base text,city text,postal_code text,numbers integer[],latitudes_e7 integer[],longitudes_e7 integer[],source_ids integer[],source_rows integer[],extras text[],duplicate_refs jsonb`;
    for (let start = 0; start < groups.length; start += 150) {
      const batch = groups.slice(start, start + 150).map((g) => {
        const sourceId = (key: number) => {
          const id = sourceIds.get(key);
          if (!id) throw new Error('Unknown source reference.');
          return id;
        };
        return {
          county_fips: fips,
          display_name: g.street,
          base_name: g.streetBase,
          search_name: normalizeStreetSearch(g.street),
          search_base: normalizeStreetSearch(g.streetBase),
          city: g.city,
          postal_code: g.postalCode,
          numbers: g.numbers,
          latitudes_e7: g.latitudesE7,
          longitudes_e7: g.longitudesE7,
          source_ids: g.sourceKeys.map(sourceId),
          source_rows: g.sourceRows,
          extras: g.extras,
          duplicate_refs: g.duplicateRefs
            ? Object.fromEntries(
                Object.entries(g.duplicateRefs).map(([ordinal, refs]) => [
                  ordinal,
                  refs.map(([key, row]) => [sourceId(key), row]),
                ]),
              )
            : null,
        };
      });
      const json = JSON.stringify(batch);
      await db.query(
        `INSERT INTO storm_addresses.streets(county_fips,display_name,base_name,search_name,search_base,city,postal_code)
        SELECT county_fips,display_name,base_name,search_name,search_base,city,postal_code FROM jsonb_to_recordset($1::jsonb) AS x(${groupDefinition})
        ON CONFLICT(county_fips,display_name,city,postal_code) DO UPDATE SET base_name=EXCLUDED.base_name,search_name=EXCLUDED.search_name,search_base=EXCLUDED.search_base`,
        [json],
      );
      await db.query(
        `INSERT INTO storm_addresses.point_groups(street_id,county_file_id,numbers,latitudes_e7,longitudes_e7,source_ids,source_rows,extras,duplicate_refs)
        SELECT s.id,$2,x.numbers,x.latitudes_e7,x.longitudes_e7,x.source_ids,x.source_rows,x.extras,x.duplicate_refs
        FROM jsonb_to_recordset($1::jsonb) AS x(${groupDefinition}) JOIN storm_addresses.streets s ON s.county_fips=x.county_fips AND s.display_name=x.display_name AND s.city=x.city AND s.postal_code=x.postal_code
        ON CONFLICT(street_id) DO UPDATE SET county_file_id=EXCLUDED.county_file_id,numbers=EXCLUDED.numbers,latitudes_e7=EXCLUDED.latitudes_e7,longitudes_e7=EXCLUDED.longitudes_e7,source_ids=EXCLUDED.source_ids,source_rows=EXCLUDED.source_rows,extras=EXCLUDED.extras,duplicate_refs=EXCLUDED.duplicate_refs`,
        [json, countyFile.id],
      );
    }
    await db.query(
      `DELETE FROM storm_addresses.point_groups p USING storm_addresses.streets s WHERE s.id=p.street_id AND s.county_fips=$1 AND p.county_file_id<>$2`,
      [fips, countyFile.id],
    );
    await db.query(
      `DELETE FROM storm_addresses.streets s WHERE s.county_fips=$1
      AND NOT EXISTS(SELECT 1 FROM storm_addresses.point_groups p WHERE p.street_id=s.id)`,
      [fips],
    );
    await db.query(
      `INSERT INTO storm_addresses.active_counties(county_fips,county_file_id) VALUES($1,$2) ON CONFLICT(county_fips) DO UPDATE SET county_file_id=EXCLUDED.county_file_id`,
      [fips, countyFile.id],
    );
    return {
      county: county.county,
      skipped: false,
      groups: groups.length,
      points: groups.reduce((sum, g) => sum + g.numbers.length, 0),
    };
  });
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name: string, fallback = '') => {
    const index = args.indexOf(name);
    return index < 0 ? fallback : (args[index + 1] ?? '');
  };
  const apply = args.includes('--apply');
  const directory = path.resolve(option('--prepared', '.local/address-index/prepared'));
  const manifest = parsePreparedManifest(
    JSON.parse(await readFile(path.join(directory, 'manifest.json'), 'utf8')),
  );
  const groupsFile = path.join(directory, manifest.groupsFile);
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(groupsFile)) digest.update(chunk);
  if (
    digest.digest('hex') !== manifest.groupsSha256 ||
    (await stat(groupsFile)).size !== manifest.groupsBytes
  )
    throw new Error('Prepared groups checksum or size mismatch.');
  const url = process.env.ADDRESS_IMPORT_DATABASE_URL;
  if (!url) throw new Error('Set ADDRESS_IMPORT_DATABASE_URL through the secure environment.');
  const parsed = new URL(url);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (!local) {
    const expected = process.env.ADDRESS_IMPORT_PROJECT_REF;
    if (
      !expected ||
      !(
        parsed.hostname === `db.${expected}.supabase.co` ||
        (parsed.hostname.endsWith('.pooler.supabase.com') &&
          parsed.username === `postgres.${expected}`)
      )
    )
      throw new Error(
        'The connection does not match ADDRESS_IMPORT_PROJECT_REF. Use the owner connection, not the runtime role.',
      );
  }
  const rights = process.env.ADDRESS_DATA_RIGHTS_CONFIRMATION;
  if (apply && !rights)
    throw new Error(
      'Record the authorized source-rights confirmation in ADDRESS_DATA_RIGHTS_CONFIRMATION.',
    );
  const database = await createPostgresLeadDatabase(url, process.env.DATABASE_SSL_CA);
  try {
    const extension = (
      await database.query<{ schema: string }>(
        `SELECT n.nspname AS schema FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='pg_trgm'`,
      )
    ).rows[0];
    if (extension && extension.schema !== 'extensions')
      throw new Error(
        'Existing pg_trgm is not in extensions. Review the migration before proceeding.',
      );
    const storage = await addressStorage(database);
    const hasIndex = (
      await database.query<{ relation: string | null }>(
        `SELECT to_regclass('storm_addresses.active_counties')::text AS relation`,
      )
    ).rows[0]?.relation;
    const active = hasIndex
      ? (
          await database.query<{ county_fips: number; sha256: string }>(
            `SELECT a.county_fips,c.sha256 FROM storm_addresses.active_counties a JOIN storm_addresses.county_files c ON c.id=a.county_file_id`,
          )
        ).rows
      : [];
    const changed = manifest.counties.filter(
      (c) => !active.some((a) => a.county_fips === c.countyFips && a.sha256 === c.archiveSha256),
    );
    const sourcePoints = manifest.counties.reduce((sum, c) => sum + c.counters.acceptedPoints, 0);
    const changedPoints = changed.reduce((sum, c) => sum + c.counters.acceptedPoints, 0);
    const capacity = Number(option('--capacity-bytes', '500000000'));
    const reserve = Number(option('--reserve-bytes', '100000000'));
    const estimated = Number(
      option(
        '--estimated-index-bytes',
        String(
          changed.length
            ? Math.ceil((manifest.groupsBytes * 1.8 * changedPoints) / sourcePoints + 20_000_000)
            : 0,
        ),
      ),
    );
    if (
      ![capacity, reserve, estimated].every(Number.isSafeInteger) ||
      capacity <= 0 ||
      reserve < 50_000_000 ||
      estimated < 0
    )
      throw new Error('Invalid storage budget.');
    // Budget new relations in addition to current storage. This deliberately
    // overestimates atomic updates, TOAST, index growth and dead tuples.
    const peak = Number(storage.database_bytes) + estimated + reserve;
    console.log(
      JSON.stringify({
        mode: apply ? 'apply' : 'dry-run',
        target: local ? 'local PostgreSQL' : 'matched Supabase project',
        counties: manifest.counties.map((c) => c.county),
        changedCounties: changed.map((c) => c.county),
        preparedBytes: manifest.groupsBytes,
        currentDatabaseBytes: Number(storage.database_bytes),
        currentAddressBytes: Number(storage.address_bytes),
        estimatedAdditionalBytes: estimated,
        reserveBytes: reserve,
        capacityBytes: capacity,
        projectedPeakBytes: peak,
        fits: peak <= capacity,
      }),
    );
    if (!apply) return;
    if (peak > capacity)
      throw new Error(
        'Insufficient verified storage headroom. No data imported; no infrastructure provisioned.',
      );
    if (args.includes('--migrate')) await migrateAddressDatabase(database);
    for await (const county of countyGroups(groupsFile)) {
      console.log(
        JSON.stringify({
          ...(await writeCounty(database, manifest, county.fips, county.groups, rights!)),
          mergedSourceGroups: county.mergedGroups,
        }),
      );
    }
    await database.exec(
      'ANALYZE storm_addresses.streets; ANALYZE storm_addresses.point_groups; ANALYZE storm_addresses.source_metadata',
    );
    console.log(JSON.stringify({ completed: true, ...(await addressStorage(database)) }));
  } finally {
    await database.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error: unknown) => {
    // Database driver errors may carry connection details. Do not print them.
    console.error(
      error instanceof Error && ['Error', 'ZodError'].includes(error.name)
        ? error.message
        : 'Import failed. Inspect the private database logs and schema.',
    );
    process.exitCode = 1;
  });
