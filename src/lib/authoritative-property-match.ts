import polygonClipping, { type Polygon } from 'polygon-clipping';
import { z } from 'zod';
import {
  propertyAddressSchema,
  type DataAttribution,
  type PropertyAddress,
  type PropertyCoordinates,
  type RoofBuildingCandidate,
} from './estimator-contract';
import { distanceMeters, footprintAreaSqFt } from './roof-estimate';
import type { ValidatedAddress } from './address-search-contract';
import { normalizeAddressText } from './address-normalization';
import { lookupRegionalPropertyParcel } from './regional-property-parcels';

export const STRATMAP_ADDRESS_URL =
  'https://feature.geographic.texas.gov/arcgis/rest/services/Address_Points/stratmap_address_points_48_most_recent/MapServer/0';
export const HCAD_PARCELS_URL =
  'https://www.gis.hctx.net/arcgis/rest/services/HCAD/Parcels/MapServer/0';

export type AuthoritativeAddressPoint = {
  id: string;
  coordinates: PropertyCoordinates;
  source: 'stratmap';
  sourceUrl: string;
  acquisitionDate?: string;
  county?: string;
};
export type AuthoritativeParcel = {
  id: string;
  coordinates: PropertyCoordinates[][];
  source: 'hcad' | 'fbcad' | 'houston-tricounty';
  sourceUrl: string;
  sourceLabel?: string;
  county?: string;
  postalCode?: string;
  residential: boolean | null;
};
export type AuthoritativePropertyAddress = {
  status: 'matched' | 'ambiguous' | 'unavailable';
  coordinates: PropertyCoordinates | null;
  addressPoint: AuthoritativeAddressPoint | null;
  parcel: AuthoritativeParcel | null;
  searchRadiusMeters: number;
  attribution: DataAttribution[];
  assumptions: string[];
  message: string;
};
export type AuthoritativeBuildingRanking = {
  candidateId: string;
  parcelOverlapRatio: number;
  addressPointInside: boolean;
  addressPointDistanceMeters: number | null;
  footprintSqFt: number;
};
export type AuthoritativeBuildingMatch = {
  status: 'matched' | 'ambiguous' | 'unavailable';
  selectedCandidateId: string | null;
  confidence: 'high' | 'low' | 'unavailable';
  rankings: AuthoritativeBuildingRanking[];
  reasons: string[];
  allowsSourceFallback: boolean;
};

const MAX_ROWS = 16;
const MAX_BYTES = 1_000_000;
const MAX_CACHE_ENTRIES = 256;
const CACHE_TTL_MS = 15 * 60_000;
class IncompleteAddressMatch extends Error {}
const publicAddressCache = new Map<
  string,
  { expires: number; result: Promise<AuthoritativePropertyAddress> }
>();
const POINT_FIELDS = [
  'objectid',
  'add_number',
  'addnum_suf',
  'st_premod',
  'st_predir',
  'st_pretyp',
  'st_presep',
  'st_name',
  'st_postyp',
  'st_posdir',
  'st_posmod',
  'full_addr',
  'post_comm',
  'post_code',
  'state',
  'county',
  'unit',
  'building',
  'source',
  'date_acq',
].join(',');
const PARCEL_FIELDS = [
  'OBJECTID',
  'HCAD_NUM',
  'site_str_num',
  'site_str_num_sfx',
  'site_str_name',
  'site_str_sfx',
  'site_str_pfx',
  'site_str_sfx_dir',
  'site_city',
  'site_zip',
  'state_class',
  'Stacked',
  'CONDO_FLAG',
  'activeAccount_flag',
  'confidential_flag',
].join(',');

const directionAliases: Record<string, string> = {
  NORTH: 'N',
  SOUTH: 'S',
  EAST: 'E',
  WEST: 'W',
  NORTHEAST: 'NE',
  NORTHWEST: 'NW',
  SOUTHEAST: 'SE',
  SOUTHWEST: 'SW',
  N: 'N',
  S: 'S',
  E: 'E',
  W: 'W',
  NE: 'NE',
  NW: 'NW',
  SE: 'SE',
  SW: 'SW',
};
const suffixGroups = [
  ['ALY', 'ALLEY', 'ALLY'],
  ['AVE', 'AVENUE', 'AV'],
  ['BLVD', 'BOULEVARD', 'BOUL'],
  ['CIR', 'CIRCLE', 'CIRC'],
  ['CT', 'COURT'],
  ['CV', 'COVE'],
  ['DR', 'DRIVE', 'DRV'],
  ['EXPY', 'EXPRESSWAY'],
  ['FWY', 'FREEWAY'],
  ['GLN', 'GLEN'],
  ['GRV', 'GROVE'],
  ['HL', 'HILL'],
  ['HLS', 'HILLS'],
  ['HOLW', 'HOLLOW'],
  ['HTS', 'HEIGHTS'],
  ['HWY', 'HIGHWAY'],
  ['LN', 'LANE'],
  ['LNDG', 'LANDING'],
  ['LOOP'],
  ['PASS'],
  ['PATH'],
  ['PKWY', 'PARKWAY', 'PKY', 'PKWAY'],
  ['PL', 'PLACE'],
  ['PLZ', 'PLAZA'],
  ['PT', 'POINT'],
  ['RD', 'ROAD'],
  ['RDG', 'RIDGE'],
  ['ROW'],
  ['RUN'],
  ['SQ', 'SQUARE'],
  ['ST', 'STREET', 'STR'],
  ['TER', 'TERRACE', 'TERR'],
  ['TRL', 'TRAIL'],
  ['VLY', 'VALLEY'],
  ['VW', 'VIEW'],
  ['WALK'],
  ['WAY'],
] as const;
const suffixAliases = new Map<string, string>(
  suffixGroups.flatMap(([canonical, ...aliases]) =>
    [canonical, ...aliases].map((alias) => [alias, canonical] as const),
  ),
);
const ordinalStreetNames: Record<string, string> = {
  FIRST: '1ST',
  SECOND: '2ND',
  THIRD: '3RD',
  FOURTH: '4TH',
  FIFTH: '5TH',
  SIXTH: '6TH',
  SEVENTH: '7TH',
  EIGHTH: '8TH',
  NINTH: '9TH',
  TENTH: '10TH',
  ELEVENTH: '11TH',
  TWELFTH: '12TH',
  THIRTEENTH: '13TH',
  FOURTEENTH: '14TH',
  FIFTEENTH: '15TH',
  SIXTEENTH: '16TH',
  SEVENTEENTH: '17TH',
  EIGHTEENTH: '18TH',
  NINETEENTH: '19TH',
  TWENTIETH: '20TH',
};

function words(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/\./g, '')
        .replace(/[^A-Z0-9' /-]/g, ' ')
        .trim()
        .replace(/\s+/g, ' ')
    : '';
}

function countyName(value: unknown) {
  return words(value)
    .replace(/ COUNTY$/, '')
    .replace(/^FORTBEND$/, 'FORT BEND');
}

function streetParts(input: string) {
  const tokens = words(input).split(' ').filter(Boolean);
  let prefix = '';
  let direction = '';
  let suffix = '';
  if (tokens.length > 1 && directionAliases[tokens[0]]) prefix = directionAliases[tokens.shift()!];
  if (tokens.length > 1 && directionAliases[tokens.at(-1)!])
    direction = directionAliases[tokens.pop()!];
  if (tokens.length > 1 && suffixAliases.has(tokens.at(-1)!))
    suffix = suffixAliases.get(tokens.pop()!)!;
  const rawName = tokens.join(' ');
  const name = ordinalStreetNames[rawName] ?? rawName;
  return {
    name,
    suffix,
    prefix,
    direction,
    street: [prefix, name, suffix, direction].filter(Boolean).join(' '),
  };
}

export type NormalizedPropertyAddress = {
  number: string;
  numberSuffix: string;
  street: string;
  streetName: string;
  streetSuffix: string;
  prefix: string;
  direction: string;
  city: string;
  postalCode: string;
};

/** Preserve cardinal directions and reject unit/range ambiguity rather than guessing a house. */
export function normalizePropertyAddressForMatching(
  address: PropertyAddress,
): NormalizedPropertyAddress | null {
  const parsed = propertyAddressSchema.safeParse(address);
  if (
    !parsed.success ||
    parsed.data.state !== 'TX' ||
    /\b(?:APT|APARTMENT|STE|SUITE|UNIT|BLDG|BUILDING|FLOOR)\b|#/i.test(parsed.data.line1)
  )
    return null;
  const match = words(parsed.data.line1).match(/^(\d{1,9})([A-Z]?)\s+([A-Z0-9][A-Z0-9' /-]*)$/);
  if (!match || Number(match[1]) < 1 || /^\d+\/\d+\b/.test(match[3])) return null;
  const street = streetParts(match[3]);
  if (!street.name || street.name.length > 70) return null;
  return {
    number: String(Number(match[1])),
    numberSuffix: match[2],
    street: street.street,
    streetName: street.name,
    streetSuffix: street.suffix,
    prefix: street.prefix,
    direction: street.direction,
    city: words(parsed.data.city),
    postalCode: parsed.data.postalCode.slice(0, 5),
  };
}

function sql(value: string) {
  return `'${value.replaceAll("'", "''")}'`;
}

function streetQueryNames(address: NormalizedPropertyAddress) {
  const prefixes = ['', address.prefix];
  if (address.prefix) {
    const expanded = Object.entries(directionAliases).find(
      ([alias, value]) => alias.length > 2 && value === address.prefix,
    )?.[0];
    if (expanded) prefixes.push(expanded);
  }
  const suffixes = ['', address.streetSuffix];
  if (address.streetSuffix)
    suffixes.push(...(suffixGroups.find((group) => group[0] === address.streetSuffix) ?? []));
  const names = [
    address.streetName,
    ...Object.keys(ordinalStreetNames).filter(
      (word) => ordinalStreetNames[word] === address.streetName,
    ),
  ];
  return [
    ...new Set(
      prefixes.flatMap((prefix) =>
        names.flatMap((name) =>
          suffixes.map((suffix) => [prefix, name, suffix].filter(Boolean).join(' ')),
        ),
      ),
    ),
  ];
}

const coordinateSchema = z.object({
  latitude: z.number().finite().min(25).max(37),
  longitude: z.number().finite().min(-107).max(-93),
});
const responseSchema = z.object({
  features: z
    .array(
      z.object({ attributes: z.record(z.string(), z.unknown()), geometry: z.unknown().optional() }),
    )
    .max(MAX_ROWS),
  exceededTransferLimit: z.boolean().optional(),
  spatialReference: z
    .object({ wkid: z.literal(4326), latestWkid: z.number().optional() })
    .optional(),
});

async function boundedJson(response: Response, signal: AbortSignal) {
  if (Number(response.headers.get('content-length')) > MAX_BYTES)
    throw new IncompleteAddressMatch('Address source response too large.');
  if (!response.ok || !response.body) throw new Error('Address source unavailable.');
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BYTES) {
        await reader.cancel();
        throw new IncompleteAddressMatch('Address source response too large.');
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  signal.throwIfAborted();
  const bytes = new Uint8Array(length);
  let position = 0;
  for (const part of parts) {
    bytes.set(part, position);
    position += part.length;
  }
  const input: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (
    input &&
    typeof input === 'object' &&
    (('exceededTransferLimit' in input && input.exceededTransferLimit === true) ||
      ('features' in input && Array.isArray(input.features) && input.features.length >= MAX_ROWS))
  )
    throw new IncompleteAddressMatch('Address match is incomplete.');
  const result = responseSchema.parse(input);
  return result.features;
}

async function query(
  url: typeof STRATMAP_ADDRESS_URL | typeof HCAD_PARCELS_URL,
  where: string,
  fields: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
  coordinates?: PropertyCoordinates,
) {
  const form = new URLSearchParams({
    f: 'json',
    where,
    outFields: fields,
    returnGeometry: 'true',
    outSR: '4326',
    returnZ: 'false',
    returnM: 'false',
    resultRecordCount: String(MAX_ROWS),
    orderByFields: url === STRATMAP_ADDRESS_URL ? 'objectid' : 'OBJECTID',
  });
  if (coordinates) {
    form.set(
      'geometry',
      JSON.stringify({
        x: coordinates.longitude,
        y: coordinates.latitude,
        spatialReference: { wkid: 4326 },
      }),
    );
    form.set('geometryType', 'esriGeometryPoint');
    form.set('spatialRel', 'esriSpatialRelIntersects');
    form.set('inSR', '4326');
  }
  return boundedJson(
    await fetchImpl(`${url}/query`, {
      method: 'POST',
      body: form,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      signal,
    }),
    signal,
  );
}

function pointInRing(point: PropertyCoordinates, ring: PropertyCoordinates[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (
      a.latitude > point.latitude !== b.latitude > point.latitude &&
      point.longitude <
        ((b.longitude - a.longitude) * (point.latitude - a.latitude)) / (b.latitude - a.latitude) +
          a.longitude
    )
      inside = !inside;
  }
  return inside;
}

function pointEdgeDistance(point: PropertyCoordinates, ring: PropertyCoordinates[]) {
  const meters = (6_371_008.8 * Math.PI) / 180;
  const cosine = Math.cos((point.latitude * Math.PI) / 180);
  let nearest = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = {
      x: (ring[i].longitude - point.longitude) * meters * cosine,
      y: (ring[i].latitude - point.latitude) * meters,
    };
    const b = {
      x: (ring[i + 1].longitude - point.longitude) * meters * cosine,
      y: (ring[i + 1].latitude - point.latitude) * meters,
    };
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, Math.hypot(a.x + t * dx, a.y + t * dy));
  }
  return nearest;
}

function polygonArea(ring: number[][]) {
  if (ring.length < 4) return 0;
  const meters = (6_371_008.8 * Math.PI) / 180;
  const cosine = Math.cos(
    ((ring.reduce((sum, point) => sum + point[1], 0) / ring.length) * Math.PI) / 180,
  );
  const [x, y] = ring[0];
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++)
    area += (ring[i][0] - x) * (ring[i + 1][1] - y) - (ring[i + 1][0] - x) * (ring[i][1] - y);
  return Math.abs(area / 2) * meters * meters * cosine * 10.76391041671;
}

function polygon(ring: PropertyCoordinates[]): Polygon {
  return [ring.map((point) => [point.longitude, point.latitude])];
}

function validParcelRing(value: unknown): PropertyCoordinates[] | null {
  const parsed = z
    .array(z.tuple([z.number().finite(), z.number().finite()]))
    .min(4)
    .max(500)
    .safeParse(value);
  if (!parsed.success) return null;
  let ring = parsed.data.map(([longitude, latitude]) => ({ latitude, longitude }));
  if (
    ring.some(
      (point) => !coordinateSchema.safeParse(point).success || distanceMeters(point, ring[0]) > 750,
    )
  )
    return null;
  if (ring[0].latitude !== ring.at(-1)!.latitude || ring[0].longitude !== ring.at(-1)!.longitude)
    return null;
  try {
    // Public parcels sometimes contain consecutive vertices only millimetres
    // apart. Validate the original shape before removing those precision
    // artifacts; never repair crossings, bridge gaps or invent a boundary.
    const union = polygonClipping.union(polygon(ring));
    if (union.length !== 1 || union[0].length !== 1 || polygonArea(union[0][0]) < 100) return null;
    const original = polygonArea(parsed.data);
    if (!original || Math.abs(polygonArea(union[0][0]) - original) / original > 0.00001)
      return null;
    const clean: PropertyCoordinates[] = [];
    for (const point of ring.slice(0, -1))
      if (!clean.length || distanceMeters(point, clean.at(-1)!) >= 0.01) clean.push(point);
    while (clean.length > 1 && distanceMeters(clean.at(-1)!, clean[0]) < 0.01) clean.pop();
    if (clean.length < 3) return null;
    ring = [...clean, clean[0]];
    const normalized = polygonClipping.union(polygon(ring));
    if (
      normalized.length !== 1 ||
      normalized[0].length !== 1 ||
      Math.abs(polygonArea(normalized[0][0]) - original) > Math.max(original * 0.00001, 0.25)
    )
      return null;
  } catch {
    return null;
  }
  return ring;
}

function parcelCenter(ring: PropertyCoordinates[]): PropertyCoordinates | null {
  const points = ring.slice(0, -1);
  const average = {
    latitude: points.reduce((sum, p) => sum + p.latitude, 0) / points.length,
    longitude: points.reduce((sum, p) => sum + p.longitude, 0) / points.length,
  };
  if (pointInRing(average, ring)) return average;
  const minX = Math.min(...points.map((p) => p.longitude)),
    maxX = Math.max(...points.map((p) => p.longitude));
  const minY = Math.min(...points.map((p) => p.latitude)),
    maxY = Math.max(...points.map((p) => p.latitude));
  for (const y of [0.25, 0.5, 0.75])
    for (const x of [0.25, 0.5, 0.75]) {
      const point = { longitude: minX + (maxX - minX) * x, latitude: minY + (maxY - minY) * y };
      if (pointInRing(point, ring)) return point;
    }
  return null;
}

function recordAddress(attributes: Record<string, unknown>, source: 'stratmap' | 'hcad') {
  const postalCode = words(source === 'stratmap' ? attributes.post_code : attributes.site_zip);
  if (
    !/^\d{5}(?:-?\d{4})?$/.test(postalCode) ||
    (source === 'stratmap' && words(attributes.state) !== 'TX')
  )
    return null;
  const number = source === 'stratmap' ? attributes.add_number : attributes.site_str_num;
  const numberSuffix = source === 'stratmap' ? attributes.addnum_suf : attributes.site_str_num_sfx;
  const street =
    source === 'stratmap'
      ? [
          attributes.st_premod,
          attributes.st_predir,
          attributes.st_pretyp,
          attributes.st_presep,
          attributes.st_name,
          attributes.st_postyp,
          attributes.st_posdir,
          attributes.st_posmod,
        ]
      : [
          attributes.site_str_pfx,
          attributes.site_str_name,
          attributes.site_str_sfx,
          attributes.site_str_sfx_dir,
        ];
  return normalizePropertyAddressForMatching({
    line1: `${words(number)}${words(numberSuffix)} ${street.map(words).filter(Boolean).join(' ')}`,
    city: words(source === 'stratmap' ? attributes.post_comm : attributes.site_city),
    postalCode: postalCode.slice(0, 5),
    state: 'TX',
  });
}

function exactAddress(
  record: NormalizedPropertyAddress | null,
  submitted: NormalizedPropertyAddress,
) {
  return (
    record &&
    record.number === submitted.number &&
    record.numberSuffix === submitted.numberSuffix &&
    record.street === submitted.street &&
    record.postalCode === submitted.postalCode &&
    record.city === submitted.city
  );
}

function uniquePoint(
  rows: Awaited<ReturnType<typeof query>>,
  submitted: NormalizedPropertyAddress,
) {
  const matched = rows.filter((row) =>
    exactAddress(recordAddress(row.attributes, 'stratmap'), submitted),
  );
  if (!matched.length) return { point: null, conflict: false };
  const points: AuthoritativeAddressPoint[] = [];
  for (const row of matched) {
    const a = row.attributes;
    if (
      words(a.unit) ||
      words(a.building) ||
      words(a.county) === '' ||
      !Number.isSafeInteger(a.objectid) ||
      (a.objectid as number) < 0 ||
      typeof a.full_addr !== 'string'
    )
      return { point: null, conflict: true };
    const full = normalizePropertyAddressForMatching({
      line1: a.full_addr,
      city: submitted.city,
      state: 'TX',
      postalCode: submitted.postalCode,
    });
    if (!exactAddress(full, submitted)) return { point: null, conflict: true };
    const geometry = z.object({ x: z.number(), y: z.number() }).safeParse(row.geometry);
    const coordinates = geometry.success
      ? { longitude: geometry.data.x, latitude: geometry.data.y }
      : null;
    if (!coordinateSchema.safeParse(coordinates).success) return { point: null, conflict: true };
    const dateCandidate =
      typeof a.date_acq === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.date_acq)
        ? a.date_acq
        : undefined;
    const acquired = dateCandidate ? new Date(`${dateCandidate}T00:00:00.000Z`) : null;
    const date =
      acquired &&
      Number.isFinite(acquired.getTime()) &&
      acquired.getTime() <= Date.now() &&
      acquired.toISOString().slice(0, 10) === dateCandidate
        ? dateCandidate
        : undefined;
    points.push({
      id: String(a.objectid),
      coordinates: coordinates!,
      source: 'stratmap',
      sourceUrl: STRATMAP_ADDRESS_URL,
      ...(date ? { acquisitionDate: date } : {}),
      county: countyName(a.county),
    });
  }
  if (points.some((point) => distanceMeters(point.coordinates, points[0].coordinates) > 1))
    return { point: null, conflict: true };
  return { point: points[0], conflict: false };
}

function uniqueParcel(
  rows: Awaited<ReturnType<typeof query>>,
  submitted: NormalizedPropertyAddress,
  spatial = false,
  trustedPoint?: AuthoritativeAddressPoint | null,
) {
  let matches = rows.filter((row) =>
    exactAddress(recordAddress(row.attributes, 'hcad'), submitted),
  );
  if (!matches.length && trustedPoint?.county === 'HARRIS') {
    // Postal communities and municipal parcel cities can differ. A city alias
    // is corroborated only by exact street/ZIP attributes AND the trusted
    // address point strictly inside this same parcel, never by street proximity.
    matches = rows.filter((row) => {
      const record = recordAddress(row.attributes, 'hcad');
      if (!record || !exactAddress({ ...record, city: submitted.city }, submitted)) return false;
      const geometry = z.object({ rings: z.array(z.unknown()).length(1) }).safeParse(row.geometry);
      const ring = geometry.success ? validParcelRing(geometry.data.rings[0]) : null;
      return Boolean(
        ring &&
          pointInRing(trustedPoint.coordinates, ring) &&
          pointEdgeDistance(trustedPoint.coordinates, ring) >= 0.5,
      );
    });
  }
  if (!matches.length) return { parcel: null, conflict: spatial && rows.length > 0 };
  if (matches.length !== 1 || (spatial && rows.length !== 1))
    return { parcel: null, conflict: true };
  const row = matches[0];
  const a = row.attributes;
  const geometry = z.object({ rings: z.array(z.unknown()).length(1) }).safeParse(row.geometry);
  const ring = geometry.success ? validParcelRing(geometry.data.rings[0]) : null;
  if (!ring || !/^\d{13}$/.test(words(a.HCAD_NUM))) return { parcel: null, conflict: true };
  const residential =
    words(a.state_class) === 'A1' &&
    words(a.activeAccount_flag) === 'Y' &&
    (a.Stacked === 0 || a.Stacked === null) &&
    ['', 'N', '0'].includes(words(a.CONDO_FLAG)) &&
    !words(a.confidential_flag).includes('Y');
  const parcel: AuthoritativeParcel = {
    id: words(a.HCAD_NUM),
    coordinates: [ring],
    source: 'hcad',
    sourceUrl: HCAD_PARCELS_URL,
    sourceLabel: 'Harris County Appraisal District — approximate public parcel boundaries',
    county: 'HARRIS',
    residential,
  };
  return { parcel, conflict: false };
}

function emptyEvidence(): AuthoritativePropertyAddress {
  return {
    status: 'unavailable',
    coordinates: null,
    addressPoint: null,
    parcel: null,
    searchRadiusMeters: 150,
    attribution: [],
    assumptions: [
      'Address points identify a property; they are not surveyed roof measurements.',
      'Public parcel boundaries are approximate and never provide roof area.',
    ],
    message: 'Please confirm the property using the aerial image.',
  };
}

async function resolveUncached(
  address: NormalizedPropertyAddress,
  fetchImpl: typeof fetch,
  localPoint?: { point: AuthoritativeAddressPoint; conflict: boolean },
): Promise<AuthoritativePropertyAddress> {
  const result = emptyEvidence();
  const signal = AbortSignal.timeout(6_000);
  const regionalLookup = (point: AuthoritativeAddressPoint) =>
    lookupRegionalPropertyParcel({
      address,
      addressPoint: { coordinates: point.coordinates, county: point.county ?? '' },
      normalizeAddress: normalizePropertyAddressForMatching,
      fetchImpl,
      signal,
    });
  const pendingRegional =
    localPoint && !localPoint.conflict && localPoint.point.county !== 'HARRIS'
      ? regionalLookup(localPoint.point)
      : undefined;
  const names = streetQueryNames(address).map(sql).join(',');
  const [points, parcels] = await Promise.allSettled([
    localPoint
      ? Promise.resolve([])
      : query(
          STRATMAP_ADDRESS_URL,
          `add_number IN (${[...new Set([address.number, `${address.number}${address.numberSuffix}`])].map(sql).join(',')}) AND UPPER(st_name) IN (${names}) AND post_code LIKE ${sql(`${address.postalCode}%`)} AND state = 'TX'`,
          POINT_FIELDS,
          fetchImpl,
          signal,
        ),
    query(
      HCAD_PARCELS_URL,
      `site_str_num = ${address.number} AND UPPER(site_str_name) IN (${names}) AND site_zip LIKE ${sql(`${address.postalCode}%`)}`,
      PARCEL_FIELDS,
      fetchImpl,
      signal,
    ),
  ]);
  const pointResult =
    localPoint ??
    (points.status === 'fulfilled'
      ? uniquePoint(points.value, address)
      : { point: null, conflict: points.reason instanceof IncompleteAddressMatch });
  let parcelResult: { parcel: AuthoritativeParcel | null; conflict: boolean } =
    parcels.status === 'fulfilled'
      ? uniqueParcel(parcels.value, address, false, pointResult.conflict ? null : pointResult.point)
      : { parcel: null, conflict: parcels.reason instanceof IncompleteAddressMatch };
  if (
    pointResult.point?.county === 'HARRIS' &&
    !parcelResult.parcel &&
    !parcelResult.conflict &&
    !signal.aborted
  ) {
    try {
      parcelResult = uniqueParcel(
        await query(
          HCAD_PARCELS_URL,
          '1=1',
          PARCEL_FIELDS,
          fetchImpl,
          signal,
          pointResult.point.coordinates,
        ),
        address,
        true,
        pointResult.conflict ? null : pointResult.point,
      );
    } catch (error) {
      if (error instanceof IncompleteAddressMatch) parcelResult.conflict = true;
      /* The exact address point can still locate the manual selection view. */
    }
  }
  if (
    pointResult.point &&
    !pointResult.conflict &&
    !parcelResult.parcel &&
    !parcelResult.conflict &&
    (pendingRegional || !signal.aborted)
  ) {
    const regional = await (pendingRegional ?? regionalLookup(pointResult.point));
    if (regional.status === 'ambiguous') parcelResult.conflict = true;
    if (regional.status === 'matched' && regional.parcel) {
      const record = regional.parcel;
      const ring = record.rings.length === 1 ? validParcelRing(record.rings[0]) : null;
      if (
        !ring ||
        record.county !== pointResult.point.county ||
        !pointInRing(pointResult.point.coordinates, ring) ||
        pointEdgeDistance(pointResult.point.coordinates, ring) < 0.5
      )
        parcelResult.conflict = true;
      else
        parcelResult.parcel = {
          id: record.id,
          coordinates: [ring],
          source: record.sourceId,
          sourceUrl: record.sourceUrl,
          sourceLabel: record.sourceLabel,
          county: record.county,
          postalCode: record.address.postalCode,
          residential: record.residential,
        };
    }
  }
  result.addressPoint = pointResult.point;
  result.parcel = parcelResult.parcel;
  if (result.parcel?.postalCode && result.parcel.postalCode !== address.postalCode)
    result.assumptions.push(
      `The selected address uses ZIP ${address.postalCode}; public parcel records list ${result.parcel.postalCode} at this property. Confirm the highlighted property and verify the mailing ZIP with the inspection team.`,
    );
  if (pointResult.point)
    result.attribution.push({
      label:
        'Texas Geographic Information Office; contributing 911 addressing authorities and H-GAC — StratMap address points',
      url: pointResult.point.sourceUrl,
    });
  if (parcelResult.parcel)
    result.attribution.push({
      label: parcelResult.parcel.sourceLabel ?? 'Public appraisal district parcel boundaries',
      url: parcelResult.parcel.sourceUrl,
    });
  const ring = parcelResult.parcel?.coordinates[0];
  const center = ring ? parcelCenter(ring) : null;
  result.coordinates = pointResult.point?.coordinates ?? center;
  const disagree =
    pointResult.point &&
    ring &&
    (pointResult.point.county !== (parcelResult.parcel?.county ?? 'HARRIS') ||
      !pointInRing(pointResult.point.coordinates, ring) ||
      pointEdgeDistance(pointResult.point.coordinates, ring) < 0.5);
  if (pointResult.conflict || parcelResult.conflict || disagree) {
    result.status = 'ambiguous';
    result.message =
      'Public address and parcel records do not identify one unambiguous property. Please choose your roof.';
    return result;
  }
  if (!result.coordinates) return result;
  result.status = 'matched';
  if (ring) {
    const extent = Math.max(...ring.map((point) => distanceMeters(point, result.coordinates!)));
    result.searchRadiusMeters = Math.max(50, Math.min(200, Math.ceil(extent + 25)));
    if (extent > 175) {
      result.status = 'ambiguous';
      result.message =
        'The parcel is too large for an automatic residential selection. Please choose your roof.';
    }
  }
  return result;
}

/** Call only after saving a contact and validating its estimator session. */
export async function resolveAuthoritativePropertyAddress(
  address: PropertyAddress,
  {
    fetchImpl = fetch,
    cache = fetchImpl === fetch,
    validatedAddress,
  }: {
    fetchImpl?: typeof fetch;
    cache?: boolean;
    validatedAddress?: ValidatedAddress;
  } = {},
): Promise<AuthoritativePropertyAddress> {
  // This hint is resolved from the private index and saved with the lead. Browser
  // coordinates are never accepted, and the point alone cannot select a building.
  const sameAddress =
    validatedAddress &&
    ['line1', 'city', 'state', 'postalCode'].every(
      (key) =>
        normalizeAddressText(address[key as keyof PropertyAddress]) ===
        normalizeAddressText(validatedAddress[key as keyof PropertyAddress]),
    );
  const acquisitionCandidate = validatedAddress?.source.dateAcquired.replace(
    /^(\d{4})(\d{2})(\d{2})$/,
    '$1-$2-$3',
  );
  const acquired =
    acquisitionCandidate && /^\d{4}-\d{2}-\d{2}$/.test(acquisitionCandidate)
      ? new Date(`${acquisitionCandidate}T00:00:00.000Z`)
      : null;
  const acquisitionDate =
    acquired &&
    Number.isFinite(acquired.getTime()) &&
    acquired.getTime() <= Date.now() &&
    acquired.toISOString().slice(0, 10) === acquisitionCandidate
      ? acquisitionCandidate
      : undefined;
  const localPoint =
    sameAddress && validatedAddress
      ? {
          point: {
            id: `${validatedAddress.source.archiveSha256}:${validatedAddress.source.sourceOrdinal}`,
            coordinates: validatedAddress.coordinates,
            source: 'stratmap' as const,
            sourceUrl: validatedAddress.source.sourceUrl,
            county: countyName(validatedAddress.county),
            ...(acquisitionDate ? { acquisitionDate } : {}),
          },
          conflict: validatedAddress.conflictingLocations,
        }
      : undefined;
  const normalized = normalizePropertyAddressForMatching(address);
  if (!normalized) {
    const result = emptyEvidence();
    if (localPoint) {
      result.status = 'ambiguous';
      result.coordinates = localPoint.point.coordinates;
      result.addressPoint = localPoint.point;
      result.attribution.push({
        label: 'Texas StratMap address points',
        url: localPoint.point.sourceUrl,
      });
    }
    return result;
  }
  const key = JSON.stringify([normalized, localPoint]);
  const now = Date.now();
  if (cache) {
    const cached = publicAddressCache.get(key);
    if (cached && cached.expires > now) return structuredClone(await cached.result);
    for (const [key, value] of publicAddressCache)
      if (value.expires <= now) publicAddressCache.delete(key);
    while (publicAddressCache.size >= MAX_CACHE_ENTRIES)
      publicAddressCache.delete(publicAddressCache.keys().next().value!);
  }
  const pending = resolveUncached(normalized, fetchImpl, localPoint).catch(() => emptyEvidence());
  if (cache) publicAddressCache.set(key, { expires: now + CACHE_TTL_MS, result: pending });
  const result = await pending;
  // Only complete matches retain the long cache. An outage or incomplete
  // property match must be able to recover on an authorized retry.
  if (cache && (result.status !== 'matched' || !result.parcel)) publicAddressCache.delete(key);
  return structuredClone(result);
}

/** Rank independent roof/building rings; never infer a roof boundary from map imagery. */
export function rankAuthoritativeBuildings(
  evidence: AuthoritativePropertyAddress,
  candidates: RoofBuildingCandidate[],
): AuthoritativeBuildingMatch {
  const result: AuthoritativeBuildingMatch = {
    status: 'unavailable',
    selectedCandidateId: null,
    confidence: 'unavailable',
    rankings: [],
    reasons: [],
    allowsSourceFallback: true,
  };
  const fail = (reason: string, allowsSourceFallback = false): AuthoritativeBuildingMatch => ({
    ...result,
    status: 'ambiguous',
    confidence: 'low',
    reasons: [reason],
    allowsSourceFallback,
  });
  if (evidence.status === 'ambiguous')
    return fail(
      'Exact, consistent address and parcel evidence is required for automatic selection.',
    );
  if (evidence.status === 'unavailable' || !evidence.coordinates || !evidence.parcel)
    return {
      ...result,
      reasons: ['Available public records do not establish a complete address-and-parcel match.'],
    };
  if (evidence.parcel.residential === false)
    return fail('This parcel is not a matching single-family residential record.');
  if (
    candidates.length > 200 ||
    new Set(candidates.map((candidate) => candidate.id)).size !== candidates.length
  )
    return fail('The building collection is incomplete or contains duplicate records.');
  const ring = evidence.parcel.coordinates[0];
  if (
    evidence.parcel.coordinates.length !== 1 ||
    !validParcelRing(ring.map((p) => [p.longitude, p.latitude]))
  )
    return fail('Complex or invalid parcel geometry needs manual confirmation.');
  const point = evidence.addressPoint?.coordinates ?? null;
  if (
    point &&
    (!coordinateSchema.safeParse(point).success ||
      !pointInRing(point, ring) ||
      pointEdgeDistance(point, ring) < 0.5)
  )
    return fail('The address point conflicts with or lies on the parcel boundary.');
  const eligible: AuthoritativeBuildingRanking[] = [];
  const incidentalNeighbors = new Set<string>();
  const corroboratedNeighbors = new Set<string>();
  const pointCorroboratedBuildings = new Set<string>();
  for (const candidate of candidates) {
    const area = footprintAreaSqFt(candidate.footprint);
    if (
      !area ||
      !['txgio-2026', 'hgac-2018', 'fema-usa-structures'].includes(candidate.sourceId ?? '') ||
      candidate.footprint.some((p) => distanceMeters(p, evidence.coordinates!) > 750)
    )
      continue;
    try {
      const overlap = polygonClipping.intersection(polygon(candidate.footprint), polygon(ring));
      const overlapArea = overlap.reduce(
        (sum, shape) =>
          sum +
          polygonArea(shape[0]) -
          shape.slice(1).reduce((sum, hole) => sum + polygonArea(hole), 0),
        0,
      );
      if (overlapArea < 1) continue;
      const ratio = Math.max(0, Math.min(1, overlapArea / area));
      const inside = point
        ? pointInRing(point, candidate.footprint) ||
          pointEdgeDistance(point, candidate.footprint) < 0.25
        : false;
      const distance = point ? (inside ? 0 : pointEdgeDistance(point, candidate.footprint)) : null;
      const rank = {
        candidateId: candidate.id,
        parcelOverlapRatio: Math.round(ratio * 10_000) / 10_000,
        addressPointInside: inside,
        addressPointDistanceMeters: distance === null ? null : Math.round(distance * 10) / 10,
        footprintSqFt: area,
      };
      result.rankings.push(rank);
      const strictInteriorPoint = Boolean(
        point &&
          pointInRing(point, candidate.footprint) &&
          pointEdgeDistance(point, candidate.footprint) >= 1,
      );
      if (strictInteriorPoint) pointCorroboratedBuildings.add(candidate.id);
      // FEMA outlines and parcel boundaries are approximate independent layers.
      // A modest edge mismatch can still identify one house when the exact
      // address point, parcel, centre and explicit single-family class agree.
      // Preserve the entire outline; never trim it to the parcel or call it a survey.
      const corroboratedFederalOutline =
        candidate.sourceId === 'fema-usa-structures' &&
        candidate.residentialUse === 'single-family' &&
        strictInteriorPoint &&
        ratio >= 0.9 &&
        pointInRing(candidate.coordinates, ring);
      if ((ratio >= 0.98 || corroboratedFederalOutline) && area >= 650 && area <= 15_000)
        eligible.push(rank);
      // Approximate parcel boundaries can clip a tiny part of the next-door
      // roof. Apply the existing 2% containment tolerance to that exterior
      // neighbor, with a small absolute cap and no address-point conflict.
      if (ratio <= 0.02 && overlapArea <= 40 && !inside) incidentalNeighbors.add(candidate.id);
      if (ratio <= 0.05 && overlapArea <= 100 && !inside) corroboratedNeighbors.add(candidate.id);
    } catch {
      return fail('A building or parcel intersection could not be validated.');
    }
  }
  result.rankings.sort(
    (a, b) =>
      Number(b.addressPointInside) - Number(a.addressPointInside) ||
      b.parcelOverlapRatio - a.parcelOverlapRatio ||
      b.footprintSqFt - a.footprintSqFt,
  );
  if (!result.rankings.length)
    return {
      ...result,
      reasons: ['No independent building outline intersects the matched parcel.'],
    };
  if (!eligible.length)
    return fail(
      'No complete primary residential building is contained in the matched parcel.',
      true,
    );
  const byArea = [...eligible].sort((a, b) => b.footprintSqFt - a.footprintSqFt);
  const primary = byArea[0];
  const secondary = byArea[1];
  if (secondary && secondary.footprintSqFt >= primary.footprintSqFt * 0.65)
    return fail('Multiple similarly sized primary structures make this property ambiguous.');
  const pointed = eligible.filter((rank) => rank.addressPointInside);
  if (pointed.length > 1) return fail('The address point falls in overlapping building outlines.');
  if (pointed.length === 1 && pointed[0].candidateId !== primary.candidateId)
    return fail('The address point and primary building evidence conflict.');
  if (!pointed.length && secondary && primary.footprintSqFt < secondary.footprintSqFt * 2)
    return fail('The parcel does not distinguish one primary house from its other structures.');
  if (
    point &&
    !pointed.length &&
    (primary.addressPointDistanceMeters === null || primary.addressPointDistanceMeters > 25)
  )
    return fail('The address point is too far from the primary residential outline.');
  if (
    result.rankings.some(
      (rank) => rank.candidateId !== primary.candidateId && rank.addressPointInside,
    )
  )
    return fail('The address point identifies a different structure on this parcel.');
  const pointCorroboratesPrimary = pointCorroboratedBuildings.has(primary.candidateId);
  if (
    result.rankings.some(
      (rank) =>
        rank.candidateId !== primary.candidateId &&
        rank.parcelOverlapRatio < 0.98 &&
        rank.footprintSqFt >= 650 &&
        !incidentalNeighbors.has(rank.candidateId) &&
        !(pointCorroboratesPrimary && corroboratedNeighbors.has(rank.candidateId)),
    )
  )
    return fail('A substantial building crosses the matched parcel boundary.');
  if (
    evidence.parcel.residential === null &&
    (!point ||
      !pointCorroboratedBuildings.has(primary.candidateId) ||
      !candidates.some(
        (candidate) =>
          candidate.id === primary.candidateId &&
          candidate.sourceId === 'fema-usa-structures' &&
          candidate.residentialUse === 'single-family',
      ))
  )
    return fail(
      'This parcel has no residential classification and independent building records do not corroborate a single-family house.',
      true,
    );
  return {
    ...result,
    status: 'matched',
    confidence: 'high',
    selectedCandidateId: primary.candidateId,
    reasons: [
      pointed.length
        ? 'Exact address point lies in the unique primary building within the matching single-family parcel.'
        : 'Exact residential parcel contains one clearly dominant primary building; no conflicting structure was found.',
      'Property identification confidence does not establish surveyed roof area, roof condition or measured slope.',
    ],
  };
}
