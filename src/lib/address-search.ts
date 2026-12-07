import { Buffer } from 'node:buffer';
import { z } from 'zod';
import { propertyAddressSchema } from './estimator-contract';
import { normalizeAddressText, parseAddressSearchQuery } from './address-normalization';
import type { AddressSuggestion, ValidatedAddress } from './address-search-contract';
import type { LeadDatabase } from './leads/database';

export type { AddressSuggestion, ValidatedAddress } from './address-search-contract';

const MAX_STREETS = 96;
const MAX_MATCHES = 64;
const MAX_SUGGESTIONS = 8;
const referenceSchema = z.tuple([
  z.number().int().min(1).max(2_147_483_647),
  z.number().int().min(1).max(2_147_483_647),
  z.number().int().min(1).max(2_147_483_647),
]);
const extrasSchema = z.tuple([
  z.string().max(15),
  z.string().max(75),
  z.string().max(75),
  z.string().max(75),
]);

type Reference = z.infer<typeof referenceSchema>;
type AddressRow = Record<string, unknown> & {
  street_id: number;
  county_file_id: number;
  ordinal: number;
  number: number;
  extra: string;
  display_name: string;
  city: string;
  postal_code: string;
  county_name: string;
};

function reference(row: AddressRow) {
  return Buffer.from(
    JSON.stringify([Number(row.street_id), Number(row.county_file_id), Number(row.ordinal)]),
  ).toString('base64url');
}

function decodeReference(value: string): Reference | null {
  if (value.length > 128 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const decoded = referenceSchema.safeParse(
      JSON.parse(Buffer.from(value, 'base64url').toString('utf8')),
    );
    if (!decoded.success) return null;
    if (Buffer.from(JSON.stringify(decoded.data)).toString('base64url') !== value) return null;
    return decoded.data;
  } catch {
    return null;
  }
}

function addressFromRow(row: AddressRow): AddressSuggestion | null {
  let extras: z.infer<typeof extrasSchema> = ['', '', '', ''];
  try {
    if (row.extra) extras = extrasSchema.parse(JSON.parse(row.extra));
  } catch {
    return null;
  }
  const [suffix, building, floor, unit] = extras.map((part) => part.trim());
  const number = `${row.number}${suffix ? (/^[A-Za-z]/.test(suffix) || /^-/.test(suffix) ? '' : ' ') + suffix : ''}`;
  const qualified = (value: string, prefix: string, existing: RegExp) =>
    value ? (existing.test(value) ? value : `${prefix} ${value}`) : '';
  const line1 = [
    number,
    row.display_name,
    qualified(building, 'BLDG', /^(?:BLDG|BUILDING)\b/i),
    qualified(floor, 'FLOOR', /^(?:FL|FLR|FLOOR)\b/i),
    qualified(unit, 'UNIT', /^(?:APT|APARTMENT|UNIT|STE|SUITE)\b|^#/i),
  ]
    .filter(Boolean)
    .join(' ');
  const parsed = propertyAddressSchema.safeParse({
    line1,
    city: row.city,
    state: 'TX',
    postalCode: row.postal_code,
  });
  if (!parsed.success) return null;
  return {
    id: reference(row),
    label: `${parsed.data.line1}, ${parsed.data.city}, TX ${parsed.data.postalCode}`,
    ...parsed.data,
    state: 'TX',
    county: row.county_name,
  };
}

const arrayIntegrity = `cardinality(p.numbers) > 0
  AND cardinality(p.numbers) = cardinality(p.latitudes_e7)
  AND cardinality(p.numbers) = cardinality(p.longitudes_e7)
  AND cardinality(p.numbers) = cardinality(p.source_ids)
  AND cardinality(p.numbers) = cardinality(p.source_rows)
  AND cardinality(p.numbers) = cardinality(p.extras)`;

async function bounded<T>(
  database: LeadDatabase,
  work: (connection: LeadDatabase) => Promise<T>,
  fuzzy = false,
) {
  return database.transaction(async (connection) => {
    await connection.query(
      fuzzy
        ? `SELECT set_config('statement_timeout','2000ms',true),set_config('pg_trgm.similarity_threshold','0.28',true)`
        : `SELECT set_config('statement_timeout','750ms',true)`,
    );
    return work(connection);
  });
}

function addressCandidatesSql(fuzzy: boolean) {
  // Keep the common street-prefix path on its small prefix indexes. In
  // particular, it must not touch cold trigram indexes or score similarities.
  const similarity = fuzzy
    ? `greatest(extensions.similarity(s.search_name,$1),extensions.similarity(s.search_base,$1)) + `
    : '';
  const fuzzyFilter = fuzzy
    ? `OR s.search_name OPERATOR(extensions.%) $1 OR s.search_base OPERATOR(extensions.%) $1`
    : '';
  return `WITH candidates AS MATERIALIZED (
    SELECT s.*, ($2=ANY(active_group.numbers)) AS exact_number, ${similarity}
      CASE WHEN s.search_name=$1 OR s.search_base=$1 THEN 2 ELSE 0 END
      + CASE WHEN s.search_name LIKE $1 || '%' OR s.search_base LIKE $1 || '%' THEN 1 ELSE 0 END
      + CASE WHEN $4 <> '' AND upper(s.city) = $4 THEN 0.2 ELSE 0 END AS relevance
    FROM storm_addresses.streets s
    JOIN storm_addresses.point_groups active_group ON active_group.street_id=s.id
    JOIN storm_addresses.active_counties active_county
      ON active_county.county_fips=s.county_fips
      AND active_county.county_file_id=active_group.county_file_id
    WHERE ($5 = '' OR s.postal_code = $5)
      AND ($2=ANY(active_group.numbers) OR EXISTS (
        SELECT 1 FROM unnest(active_group.numbers) AS candidate_number
        WHERE candidate_number::text LIKE $3 || '%'
      ))
      AND (s.search_name LIKE $1 || '%' OR s.search_base LIKE $1 || '%' ${fuzzyFilter})
    ORDER BY exact_number DESC, relevance DESC, s.search_name, s.id LIMIT ${MAX_STREETS}
  )
  SELECT s.id AS street_id,p.county_file_id,a.ordinal,a.number,a.extra,
    s.display_name,s.city,s.postal_code,c.county_name
  FROM candidates s
  JOIN storm_addresses.active_counties current ON current.county_fips=s.county_fips
  JOIN storm_addresses.county_files c ON c.id=current.county_file_id
  JOIN storm_addresses.point_groups p ON p.street_id=s.id AND p.county_file_id=c.id
  CROSS JOIN LATERAL unnest(p.numbers,p.extras) WITH ORDINALITY AS a(number,extra,ordinal)
  WHERE ${arrayIntegrity}
    AND (a.number=$2 OR a.number::text LIKE $3 || '%')
    AND ($6 = '' OR upper(coalesce(nullif(a.extra,'')::jsonb->>0,''))=$6)
    AND ($7 = '' OR regexp_replace(regexp_replace(upper(coalesce(nullif(a.extra,'')::jsonb->>3,'')),
      '^(APT|APARTMENT|UNIT|STE|SUITE|#)[[:space:]]*','',''), '[^A-Z0-9]','','g') LIKE $7 || '%')
  ORDER BY (a.number=$2) DESC,s.relevance DESC,(a.extra='') DESC,
    s.city,s.postal_code,s.display_name,a.number,a.extra,a.ordinal
  LIMIT ${MAX_MATCHES}`;
}

export function createAddressSearch(database: LeadDatabase) {
  return {
    async status(): Promise<boolean> {
      const exists = await database.query<{ relation: string | null }>(
        `SELECT to_regclass('storm_addresses.active_counties')::text AS relation`,
      );
      if (!exists.rows[0]?.relation) return false;
      const result = await database.query<{ available: boolean }>(`SELECT EXISTS (
        SELECT 1 FROM storm_addresses.active_counties a
        JOIN storm_addresses.county_files c ON c.id = a.county_file_id AND c.county_fips = a.county_fips
        JOIN storm_addresses.point_groups p ON p.county_file_id = c.id
        WHERE ${arrayIntegrity} LIMIT 1
      ) AS available`);
      return result.rows[0]?.available === true;
    },

    async search(value: string): Promise<AddressSuggestion[]> {
      const query = parseAddressSearchQuery(value);
      if (!query) return [];
      const parameters = [
        query.street,
        query.number,
        query.numberPrefix,
        query.city,
        query.postalCode,
        query.numberSuffix,
        query.unit,
      ];
      let result = await bounded(database, (connection) =>
        connection.query<AddressRow>(addressCandidatesSql(false), parameters),
      );
      // A street prefix alone is not an address match: a missing house number
      // or unit must still permit the independent fuzzy street-name fallback.
      if (!result.rows.length && query.street.replace(/[^A-Z]/g, '').length >= 4)
        result = await bounded(
          database,
          (connection) => connection.query<AddressRow>(addressCandidatesSql(true), parameters),
          true,
        );
      const seen = new Set<string>();
      const suggestions: AddressSuggestion[] = [];
      for (const row of result.rows) {
        const suggestion = addressFromRow(row);
        if (!suggestion) continue;
        const key = normalizeAddressText(suggestion.label);
        if (seen.has(key)) continue;
        seen.add(key);
        suggestions.push(suggestion);
        if (suggestions.length === MAX_SUGGESTIONS) break;
      }
      return suggestions;
    },

    async resolve(value: string): Promise<ValidatedAddress | null> {
      const decoded = decodeReference(value);
      if (!decoded) return null;
      const result = await bounded(database, (connection) =>
        connection.query<AddressRow>(
          `SELECT s.id AS street_id,p.county_file_id,$3::integer AS ordinal,
            p.numbers[$3] AS number,p.extras[$3] AS extra,
            p.latitudes_e7[$3] AS latitude_e7,p.longitudes_e7[$3] AS longitude_e7,
            s.display_name,s.search_name,s.city,s.postal_code,s.county_fips,c.county_name,
            c.sha256,c.source_url,m.source_name,m.date_acquired,m.date_updated_raw,
            p.source_rows[$3] AS source_ordinal,r.collection_id,r.release_year,
            EXISTS (
              SELECT 1 FROM storm_addresses.streets other_street
              JOIN storm_addresses.active_counties other_active ON other_active.county_fips=other_street.county_fips
              JOIN storm_addresses.point_groups other_group ON other_group.street_id=other_street.id
                AND other_group.county_file_id=other_active.county_file_id
              CROSS JOIN LATERAL unnest(other_group.numbers,other_group.extras,
                other_group.latitudes_e7,other_group.longitudes_e7) AS other_point(number,extra,latitude,longitude)
              WHERE other_street.search_name=s.search_name AND other_street.city=s.city
                AND other_street.postal_code=s.postal_code AND other_point.number=p.numbers[$3]
                AND other_point.extra=p.extras[$3]
                AND (other_point.latitude<>p.latitudes_e7[$3] OR other_point.longitude<>p.longitudes_e7[$3])
            ) AS conflicting_locations
          FROM storm_addresses.streets s
          JOIN storm_addresses.point_groups p ON p.street_id=s.id
          JOIN storm_addresses.active_counties current ON current.county_fips=s.county_fips
            AND current.county_file_id=p.county_file_id
          JOIN storm_addresses.county_files c ON c.id=p.county_file_id AND c.county_fips=s.county_fips
          JOIN storm_addresses.releases r ON r.id=c.release_id
          JOIN storm_addresses.source_metadata m ON m.id=p.source_ids[$3] AND m.county_file_id=c.id
          WHERE s.id=$1 AND p.county_file_id=$2 AND $3 BETWEEN 1 AND cardinality(p.numbers)
            AND ${arrayIntegrity}
          LIMIT 1`,
          decoded,
        ),
      );
      const row = result.rows[0];
      if (!row) return null;
      const suggestion = addressFromRow(row);
      const latitude = Number(row.latitude_e7) / 10_000_000;
      const longitude = Number(row.longitude_e7) / 10_000_000;
      if (
        !suggestion ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      )
        return null;
      return {
        ...suggestion,
        coordinates: { latitude, longitude },
        source: {
          collectionId: String(row.collection_id),
          releaseYear: Number(row.release_year),
          countyFips: Number(row.county_fips),
          archiveSha256: String(row.sha256),
          sourceOrdinal: Number(row.source_ordinal),
          dateAcquired: String(row.date_acquired),
          dateUpdatedRaw: String(row.date_updated_raw),
          sourceName: String(row.source_name),
          sourceUrl: String(row.source_url),
        },
        conflictingLocations: row.conflicting_locations === true,
      };
    },
  };
}
