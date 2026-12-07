import { z } from 'zod';
import {
  estimateSelectionSchema,
  propertyAddressSchema,
  type DataAttribution,
  type EstimateSelection,
  type PropertyAddress,
  type PropertyCoordinates,
  type RoofEstimate,
  type RoofMaterial,
  type RoofProperty,
} from './estimator-contract';

export type RoofEnvironment = {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT?: string;
  ROOF_PROPERTY_PROVIDER_URL?: string;
  ROOF_PROPERTY_PROVIDER_TOKEN?: string;
  ROOF_PROPERTY_PROVIDER_LICENSE_CONFIRMED?: string;
  ROOF_PROPERTY_PROVIDER_SOURCE_NAME?: string;
  ROOF_PROPERTY_PROVIDER_SOURCE_URL?: string;
  ROOF_FOOTPRINT_OVERPASS_URL?: string;
  ROOF_FOOTPRINT_OVERPASS_TOKEN?: string;
  ROOF_ESTIMATE_PRICING_JSON?: string;
};

type LookupOptions = { env?: RoofEnvironment; fetchImpl?: typeof fetch };
const CENSUS_URL = 'https://geocoding.geo.census.gov/geocoder/locations/addressbatch';
const CENSUS_ATTRIBUTION = {
  label: 'U.S. Census Bureau address-range geocoding',
  url: 'https://www.census.gov/programs-surveys/geography/technical-documentation/complete-technical-documentation/census-geocoder.html',
};
const OSM_ATTRIBUTION = {
  label: '© OpenStreetMap contributors, ODbL',
  url: 'https://www.openstreetmap.org/copyright',
};
const MAX_RESPONSE_BYTES = 2_000_000;
const EARTH_RADIUS_METERS = 6_371_008.8;
const SQ_FT_PER_SQ_METER = 10.7639104167;
const RADIANS = Math.PI / 180;
const MIN_FOOTPRINT_SQ_FT = 200;
const MAX_FOOTPRINT_SQ_FT = 200_000;

const coordinateSchema = z
  .object({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  })
  .strict();

const licensedPropertySchema = z
  .object({
    address: propertyAddressSchema,
    coordinates: coordinateSchema,
    footprint: z.array(coordinateSchema).min(4).max(500),
    roofAreaSqFt: z.number().finite().positive().max(600_000).optional(),
    pitchRise: z.number().finite().min(0).max(18).optional(),
    confidence: z.enum(['high', 'medium']),
    assumptions: z.array(z.string().trim().min(1).max(400)).max(12).optional().default([]),
  })
  .strict();

const rateSchema = z
  .object({
    lowPerSqFt: z.number().finite().positive().max(500),
    highPerSqFt: z.number().finite().positive().max(500),
    wastePercent: z.number().finite().min(0).max(30),
  })
  .strict()
  .refine((value) => value.highPerSqFt >= value.lowPerSqFt);

const flatRateSchema = z
  .object({
    lowPerSqFt: z.number().finite().positive().max(500),
    highPerSqFt: z.number().finite().positive().max(500),
    wastePercent: z.literal(0),
    contractorApproved: z.boolean(),
    maxAreaSqFt: z.number().finite().min(200).max(200_000).optional().default(10_000),
  })
  .strict()
  .refine((value) => value.highPerSqFt >= value.lowPerSqFt);

const pricingSchema = z
  .object({
    approved: z.literal(true),
    version: z.string().trim().min(1).max(80),
    currency: z.literal('USD'),
    materials: z
      .object({
        'asphalt-shingles': rateSchema.optional(),
        'standing-seam-metal': rateSchema.optional(),
        'flat-roofing': flatRateSchema.optional().catch(undefined),
      })
      .strict(),
  })
  .strict();

function round(value: number, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function manualProperty(
  message: string,
  coordinates: PropertyCoordinates | null = null,
  attribution: DataAttribution[] = [],
): RoofProperty {
  return {
    status: 'manual_assessment',
    coordinates,
    footprintSqFt: null,
    footprint: null,
    roofAreaSqFt: null,
    pitchRise: null,
    confidence: coordinates ? 'low' : 'unavailable',
    source: coordinates ? 'U.S. Census Bureau' : 'Manual assessment',
    sourceUrl: coordinates ? CENSUS_ATTRIBUTION.url : null,
    attribution,
    assumptions: coordinates
      ? [
          'The address location is interpolated along a street address range, not a surveyed roof location.',
        ]
      : [],
    message,
    requiresConfirmation: false,
  };
}

/** Only operator-configured public HTTPS endpoints are accepted; customers never supply a URL. */
export function isPublicHttpsEndpoint(value?: string): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search)
      return false;
    if (
      !host.includes('.') ||
      host.includes(':') ||
      /\.(?:local|localhost|internal|test|invalid)$/.test(host)
    )
      return false;
    if (
      /^(?:localhost|127\.|0\.|10\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
    )
      return false;
    return true;
  } catch {
    return false;
  }
}

async function requestText(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<string> {
  const response = await fetchImpl(url, {
    ...init,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (
    !response.ok ||
    Number(response.headers.get('content-length')) > MAX_RESPONSE_BYTES ||
    !response.body
  ) {
    throw new Error('Property data is unavailable.');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('Property data exceeds the supported response size.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const buffer = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/** Parse the single batch-result row, including quoted commas and doubled quotes. */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(field);
      field = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((cell) => cell.length)) rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (quoted) throw new Error('Invalid geocoder response.');
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

async function censusLocation(address: PropertyAddress, fetchImpl: typeof fetch) {
  const csv =
    ['property', address.line1, address.city, address.state, address.postalCode]
      .map(csvCell)
      .join(',') + '\n';
  const form = new FormData();
  form.set('addressFile', new Blob([csv], { type: 'text/csv' }), 'address.csv');
  form.set('benchmark', 'Public_AR_Current');
  const text = await requestText(fetchImpl, CENSUS_URL, { method: 'POST', body: form });
  const rows = parseCsvRows(text);
  if (
    rows.length !== 1 ||
    rows[0][0] !== 'property' ||
    rows[0][2] !== 'Match' ||
    rows[0][3] !== 'Exact'
  )
    return null;
  const matched = rows[0][4]?.split(',').map((part) => part.trim());
  if (
    !matched ||
    matched.length !== 4 ||
    !sameAddress(address, {
      line1: matched[0],
      city: matched[1],
      state: matched[2] as PropertyAddress['state'],
      postalCode: matched[3],
    })
  )
    return null;
  const values = rows[0][5]?.split(',').map(Number);
  if (values?.length !== 2) return null;
  const parsed = coordinateSchema.safeParse({ longitude: values[0], latitude: values[1] });
  return parsed.success ? parsed.data : null;
}

function streetKey(value: string): string {
  const words: Record<string, string> = {
    STREET: 'ST',
    ROAD: 'RD',
    AVENUE: 'AVE',
    DRIVE: 'DR',
    LANE: 'LN',
    COURT: 'CT',
    BOULEVARD: 'BLVD',
    HIGHWAY: 'HWY',
    PARKWAY: 'PKWY',
    CIRCLE: 'CIR',
    PLACE: 'PL',
    TERRACE: 'TER',
    TRAIL: 'TRL',
    NORTH: 'N',
    SOUTH: 'S',
    EAST: 'E',
    WEST: 'W',
    NORTHEAST: 'NE',
    NORTHWEST: 'NW',
    SOUTHEAST: 'SE',
    SOUTHWEST: 'SW',
  };
  return value
    .toUpperCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => words[word] ?? word)
    .join(' ');
}

function sameAddress(a: PropertyAddress, b: PropertyAddress): boolean {
  return (
    streetKey(a.line1) === streetKey(b.line1) &&
    streetKey(a.city) === streetKey(b.city) &&
    a.state === b.state &&
    a.postalCode.slice(0, 5) === b.postalCode.slice(0, 5)
  );
}

type OsmElement = {
  type: 'way' | 'node';
  id: number;
  lat?: number;
  lon?: number;
  tags: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
};

const osmElementSchema = z.object({
  type: z.enum(['way', 'node']),
  id: z.number().int().positive(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lon: z.number().finite().min(-180).max(180).optional(),
  tags: z.record(z.string(), z.string().max(500)).optional().default({}),
  geometry: z
    .array(
      z.object({
        lat: z.number().finite().min(-90).max(90),
        lon: z.number().finite().min(-180).max(180),
      }),
    )
    .max(500)
    .optional(),
});

function addressTagMatches(tags: Record<string, string>, address: PropertyAddress): boolean {
  const parts = /^(\S+)\s+(.+)$/.exec(address.line1);
  if (
    !parts ||
    streetKey(tags['addr:housenumber'] ?? '') !== streetKey(parts[1]) ||
    streetKey(tags['addr:street'] ?? '') !== streetKey(parts[2])
  )
    return false;
  if (tags['addr:postcode'] && tags['addr:postcode'].slice(0, 5) !== address.postalCode.slice(0, 5))
    return false;
  if (tags['addr:city'] && streetKey(tags['addr:city']) !== streetKey(address.city)) return false;
  if (tags['addr:state'] && streetKey(tags['addr:state']) !== address.state) return false;
  return true;
}

export function distanceMeters(a: PropertyCoordinates, b: PropertyCoordinates): number {
  const lat = ((a.latitude + b.latitude) / 2) * RADIANS;
  return (
    Math.hypot(
      (a.longitude - b.longitude) * RADIANS * Math.cos(lat),
      (a.latitude - b.latitude) * RADIANS,
    ) * EARTH_RADIUS_METERS
  );
}

function pointInPolygon(point: PropertyCoordinates, polygon: PropertyCoordinates[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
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

function orientation(
  a: PropertyCoordinates,
  b: PropertyCoordinates,
  c: PropertyCoordinates,
): number {
  return (
    (b.longitude - a.longitude) * (c.latitude - a.latitude) -
    (b.latitude - a.latitude) * (c.longitude - a.longitude)
  );
}

function pointOnSegment(
  point: PropertyCoordinates,
  a: PropertyCoordinates,
  b: PropertyCoordinates,
): boolean {
  const epsilon = 1e-14;
  return (
    Math.abs(orientation(a, b, point)) < epsilon &&
    point.longitude >= Math.min(a.longitude, b.longitude) - epsilon &&
    point.longitude <= Math.max(a.longitude, b.longitude) + epsilon &&
    point.latitude >= Math.min(a.latitude, b.latitude) - epsilon &&
    point.latitude <= Math.max(a.latitude, b.latitude) + epsilon
  );
}

/** Locally projected shoelace area for bounded building rings, never a rectangular bounding box. */
export function footprintAreaSqFt(polygon: PropertyCoordinates[]): number | null {
  if (
    polygon.length < 4 ||
    polygon.length > 500 ||
    polygon.some((point) => !coordinateSchema.safeParse(point).success)
  )
    return null;
  const first = polygon[0];
  const last = polygon[polygon.length - 1];
  if (first.latitude !== last.latitude || first.longitude !== last.longitude) return null;
  if (polygon.some((point) => distanceMeters(first, point) > 750)) return null;
  for (let i = 0; i < polygon.length - 1; i++) {
    if (distanceMeters(polygon[i], polygon[i + 1]) < 0.01) return null;
    for (let j = i + 2; j < polygon.length - 1; j++) {
      if (i === 0 && j === polygon.length - 2) continue;
      const a = polygon[i];
      const b = polygon[i + 1];
      const c = polygon[j];
      const d = polygon[j + 1];
      if (
        orientation(a, b, c) * orientation(a, b, d) < 0 &&
        orientation(c, d, a) * orientation(c, d, b) < 0
      )
        return null;
      if (
        pointOnSegment(a, c, d) ||
        pointOnSegment(b, c, d) ||
        pointOnSegment(c, a, b) ||
        pointOnSegment(d, a, b)
      )
        return null;
      if (
        distanceMeters(a, c) < 0.01 ||
        distanceMeters(a, d) < 0.01 ||
        distanceMeters(b, c) < 0.01 ||
        distanceMeters(b, d) < 0.01
      )
        return null;
    }
  }
  const lat =
    (polygon.slice(0, -1).reduce((sum, point) => sum + point.latitude, 0) / (polygon.length - 1)) *
    RADIANS;
  const project = (point: PropertyCoordinates) => ({
    x: (point.longitude - first.longitude) * RADIANS * EARTH_RADIUS_METERS * Math.cos(lat),
    y: (point.latitude - first.latitude) * RADIANS * EARTH_RADIUS_METERS,
  });
  let area = 0;
  for (let i = 0; i < polygon.length - 1; i++) {
    const a = project(polygon[i]);
    const b = project(polygon[i + 1]);
    area += a.x * b.y - b.x * a.y;
  }
  const squareFeet = (Math.abs(area) / 2) * SQ_FT_PER_SQ_METER;
  return Number.isFinite(squareFeet) &&
    squareFeet >= MIN_FOOTPRINT_SQ_FT &&
    squareFeet <= MAX_FOOTPRINT_SQ_FT
    ? round(squareFeet)
    : null;
}

function polygonCenter(polygon: PropertyCoordinates[]): PropertyCoordinates {
  const points = polygon.slice(0, -1);
  return {
    latitude: points.reduce((sum, point) => sum + point.latitude, 0) / points.length,
    longitude: points.reduce((sum, point) => sum + point.longitude, 0) / points.length,
  };
}

export async function geocodePropertyAddress(
  address: PropertyAddress,
  fetchImpl: typeof fetch = fetch,
) {
  const parsed = propertyAddressSchema.safeParse(address);
  return parsed.success ? censusLocation(parsed.data, fetchImpl) : null;
}

function roofTagPitch(tags: Record<string, string>): number | null {
  const degrees = Number((tags['roof:angle'] ?? '').replace(/°$/, ''));
  if (!tags['roof:angle'] || !Number.isFinite(degrees) || degrees < 0 || degrees > 56.3)
    return null;
  return round(Math.tan(degrees * RADIANS) * 12, 2);
}

async function osmProperty(
  address: PropertyAddress,
  coordinates: PropertyCoordinates,
  env: RoofEnvironment,
  fetchImpl: typeof fetch,
): Promise<RoofProperty> {
  if (!isPublicHttpsEndpoint(env.ROOF_FOOTPRINT_OVERPASS_URL)) {
    return manualProperty(
      'Your request is saved. We’ll assess this property directly because an automatic roof outline is not available.',
      coordinates,
      [CENSUS_ATTRIBUTION],
    );
  }
  const query = `[out:json][timeout:8];(way(around:150,${coordinates.latitude},${coordinates.longitude})["building"];node(around:150,${coordinates.latitude},${coordinates.longitude})["addr:housenumber"];);out geom;`;
  const body = new URLSearchParams({ data: query });
  const text = await requestText(fetchImpl, env.ROOF_FOOTPRINT_OVERPASS_URL!, {
    method: 'POST',
    body,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(env.ROOF_FOOTPRINT_OVERPASS_TOKEN
        ? { Authorization: `Bearer ${env.ROOF_FOOTPRINT_OVERPASS_TOKEN}` }
        : {}),
    },
  });
  const raw = z.object({ elements: z.array(z.unknown()).max(1000) }).parse(JSON.parse(text));
  const elements = raw.elements.flatMap((value) => {
    const result = osmElementSchema.safeParse(value);
    return result.success ? [result.data as OsmElement] : [];
  });
  const addressNodes = elements.filter(
    (element) =>
      element.type === 'node' &&
      element.lat !== undefined &&
      element.lon !== undefined &&
      addressTagMatches(element.tags, address),
  );
  const candidates = elements.flatMap((element) => {
    if (
      element.type !== 'way' ||
      !element.geometry ||
      !element.tags.building ||
      ['no', 'garage', 'garages', 'shed', 'greenhouse', 'carport', 'construction', 'roof'].includes(
        element.tags.building,
      )
    )
      return [];
    const polygon = element.geometry.map((point) => ({
      latitude: point.lat,
      longitude: point.lon,
    }));
    const area = footprintAreaSqFt(polygon);
    if (!area || polygon.some((point) => distanceMeters(point, coordinates) > 250)) return [];
    const exactAddress = addressTagMatches(element.tags, address);
    const insideAddress = addressNodes.some((node) =>
      pointInPolygon({ latitude: node.lat!, longitude: node.lon! }, polygon),
    );
    return exactAddress || insideAddress ? [{ element, polygon, area }] : [];
  });
  if (candidates.length !== 1) {
    return manualProperty(
      'Your request is saved. We couldn’t confidently identify one roof for this address, so our team will review it with you.',
      coordinates,
      [CENSUS_ATTRIBUTION, OSM_ATTRIBUTION],
    );
  }
  const { element, polygon, area } = candidates[0];
  const pitchRise = roofTagPitch(element.tags);
  return {
    status: 'located',
    coordinates: polygonCenter(polygon),
    footprintSqFt: area,
    footprint: polygon,
    roofAreaSqFt: null,
    pitchRise,
    confidence: 'medium',
    source: 'OpenStreetMap building outline',
    sourceUrl: OSM_ATTRIBUTION.url,
    attribution: [CENSUS_ATTRIBUTION, OSM_ATTRIBUTION],
    assumptions: [
      'The mapped building outline matches the submitted street address; please confirm the outline is your building.',
      'A building footprint excludes roof slope and may not include roof overhangs or recent additions.',
      ...(pitchRise === null
        ? ['Roof slope has not been measured. Any slope you choose is a preliminary assumption.']
        : ['Roof slope comes from community map data and must be verified during inspection.']),
    ],
    message: 'We found a mapped building outline for your address. Confirm it before continuing.',
    requiresConfirmation: true,
  };
}

async function licensedProperty(
  address: PropertyAddress,
  env: RoofEnvironment,
  fetchImpl: typeof fetch,
): Promise<RoofProperty> {
  if (
    env.ROOF_PROPERTY_PROVIDER_LICENSE_CONFIRMED !== 'true' ||
    !isPublicHttpsEndpoint(env.ROOF_PROPERTY_PROVIDER_URL) ||
    !env.ROOF_PROPERTY_PROVIDER_SOURCE_NAME?.trim() ||
    !isPublicHttpsEndpoint(env.ROOF_PROPERTY_PROVIDER_SOURCE_URL)
  ) {
    return manualProperty(
      'Your request is saved. Our team will review this property and arrange an assessment with you.',
    );
  }
  const text = await requestText(fetchImpl, env.ROOF_PROPERTY_PROVIDER_URL!, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(env.ROOF_PROPERTY_PROVIDER_TOKEN
        ? { Authorization: `Bearer ${env.ROOF_PROPERTY_PROVIDER_TOKEN}` }
        : {}),
    },
    body: JSON.stringify({ address }),
  });
  const data = licensedPropertySchema.parse(JSON.parse(text));
  const area = footprintAreaSqFt(data.footprint);
  if (
    !sameAddress(address, data.address) ||
    !area ||
    data.footprint.some((point) => distanceMeters(point, data.coordinates) > 750) ||
    (data.roofAreaSqFt !== undefined &&
      (data.roofAreaSqFt < area * 0.95 || data.roofAreaSqFt > area * 3))
  ) {
    return manualProperty(
      'Your request is saved. The available roof data needs a professional check before we can estimate it.',
    );
  }
  const source = env.ROOF_PROPERTY_PROVIDER_SOURCE_NAME!.trim().slice(0, 150);
  const sourceUrl = env.ROOF_PROPERTY_PROVIDER_SOURCE_URL!;
  return {
    status: 'located',
    coordinates: data.coordinates,
    footprintSqFt: area,
    footprint: data.footprint,
    roofAreaSqFt: data.roofAreaSqFt === undefined ? null : round(data.roofAreaSqFt),
    pitchRise: data.pitchRise ?? null,
    confidence: data.confidence,
    source,
    sourceUrl,
    attribution: [{ label: source, url: sourceUrl }],
    assumptions: [
      ...data.assumptions,
      'This preliminary result is subject to a professional roof inspection.',
      ...(data.pitchRise === undefined
        ? ['Roof slope has not been supplied; any slope you choose is an assumption.']
        : []),
    ],
    message: 'We found roof data for your address. Confirm the building outline before continuing.',
    requiresConfirmation: true,
  };
}

/** Must be invoked only after the backend persists the lead and authorizes its estimation session. */
export async function locateProperty(
  addressInput: PropertyAddress,
  { env = process.env, fetchImpl = fetch }: LookupOptions = {},
): Promise<RoofProperty> {
  const parsed = propertyAddressSchema.safeParse(addressInput);
  if (!parsed.success)
    return manualProperty('We need a complete property address before locating a roof.');
  let locatedCoordinates: PropertyCoordinates | null = null;
  try {
    if (env.ROOF_PROPERTY_PROVIDER_URL) return await licensedProperty(parsed.data, env, fetchImpl);
    const coordinates = await censusLocation(parsed.data, fetchImpl);
    locatedCoordinates = coordinates;
    if (!coordinates)
      return manualProperty(
        'Your request is saved. We couldn’t locate this address reliably, so our team will review it with you.',
      );
    return await osmProperty(parsed.data, coordinates, env, fetchImpl);
  } catch {
    return manualProperty(
      'Your request is saved. Automatic roof data is unavailable right now, so our team will help with a manual assessment.',
      locatedCoordinates,
      locatedCoordinates ? [CENSUS_ATTRIBUTION] : [],
    );
  }
}

export function calculateRoofSurfaceArea(footprintSqFt: number, pitchRise: number): number | null {
  if (
    !Number.isFinite(footprintSqFt) ||
    footprintSqFt < MIN_FOOTPRINT_SQ_FT ||
    footprintSqFt > MAX_FOOTPRINT_SQ_FT ||
    !Number.isFinite(pitchRise) ||
    pitchRise < 0 ||
    pitchRise > 18
  )
    return null;
  return round((footprintSqFt * Math.hypot(12, pitchRise)) / 12);
}

export function approvedRoofPricing(env: RoofEnvironment = process.env) {
  try {
    const parsed = pricingSchema.safeParse(JSON.parse(env.ROOF_ESTIMATE_PRICING_JSON ?? 'null'));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function provisionalFlatPricingAllowed(env: RoofEnvironment = process.env): boolean {
  return (
    env.ROOF_ESTIMATE_ALLOW_PROVISIONAL_FLAT === 'true' &&
    env.VERCEL_ENV !== 'production' &&
    (env.VERCEL_ENV === 'preview' || ['test', 'development'].includes(env.NODE_ENV ?? ''))
  );
}

export function roofMaterialPricing(material: RoofMaterial, env: RoofEnvironment = process.env) {
  const pricing = approvedRoofPricing(env);
  if (!pricing) return null;
  if (material === 'flat-roofing') {
    const rate = pricing.materials['flat-roofing'];
    const provisionalAllowed = provisionalFlatPricingAllowed(env);
    if (!rate || (!rate.contractorApproved && !provisionalAllowed)) return null;
    return {
      version: pricing.version,
      rate,
      provisional: !rate.contractorApproved,
      maxAreaSqFt: rate.maxAreaSqFt,
    };
  }
  const rate = pricing.materials[material];
  return rate ? { version: pricing.version, rate, provisional: false, maxAreaSqFt: null } : null;
}

export function flatRoofReviewReason({
  material,
  footprints,
  pitchRises,
  footprintSqFt,
  confidence,
  maxAreaSqFt = 10_000,
}: {
  material: RoofMaterial;
  footprints: PropertyCoordinates[][];
  pitchRises: number[];
  footprintSqFt: number;
  confidence: RoofProperty['confidence'];
  maxAreaSqFt?: number;
}): string | null {
  const hasFlat = pitchRises.some((rise) => rise === 0);
  if (!hasFlat && material !== 'flat-roofing') return null;
  if (hasFlat && pitchRises.some((rise) => rise !== 0))
    return 'Your property combines flat and pitched roofs. Our team will review the roofing systems and price each section separately.';
  if (material !== 'flat-roofing')
    return 'Flat roofs need a suitable roofing system and drainage assessment. Select flat roofing or request a free professional inspection.';
  if (pitchRises.some((rise) => rise !== 0))
    return 'Flat roofing pricing requires a confirmed flat roof. Our team will review the selected slope and suitable roofing system.';
  if (!['high', 'medium'].includes(confidence))
    return 'The roof data needs to be verified before we can price this flat roof. Your information is saved for a professional inspection.';
  const corners = footprints[0]
    ? new Set(footprints[0].map((point) => `${point.latitude},${point.longitude}`)).size
    : 0;
  if (footprints.length !== 1 || footprintSqFt > maxAreaSqFt || corners > 20)
    return 'This flat roof needs a professional review of its size, layout, roofing system and drainage before we can provide a price.';
  return null;
}

export function calculateEstimate(
  property: RoofProperty,
  selectionInput: EstimateSelection,
  env: RoofEnvironment = process.env,
): RoofEstimate {
  const selection = estimateSelectionSchema.safeParse(selectionInput);
  const material: RoofMaterial = selection.success ? selection.data.material : 'asphalt-shingles';
  const pitchRise = selection.success ? (selection.data.pitchRise ?? property.pitchRise) : null;
  const base: RoofEstimate = {
    status: 'manual_assessment',
    material,
    footprintSqFt: property.footprintSqFt ?? 0,
    roofAreaSqFt: null,
    pitchRise,
    wastePercent: 0,
    priceLow: null,
    priceHigh: null,
    currency: 'USD',
    confidence: property.confidence,
    assumptions: [...property.assumptions],
    pricingVersion: null,
    message: 'Your request is saved. Our team will prepare an estimate after reviewing your roof.',
  };
  const verifiedFootprint = property.footprint ? footprintAreaSqFt(property.footprint) : null;
  if (
    !selection.success ||
    property.status !== 'located' ||
    !property.footprintSqFt ||
    !property.footprint ||
    !verifiedFootprint ||
    Math.abs(property.footprintSqFt - verifiedFootprint) > verifiedFootprint * 0.02 ||
    (property.roofAreaSqFt !== null &&
      (!Number.isFinite(property.roofAreaSqFt) ||
        property.roofAreaSqFt < verifiedFootprint * 0.95 ||
        property.roofAreaSqFt > verifiedFootprint * 3)) ||
    !['high', 'medium'].includes(property.confidence)
  )
    return base;
  if (pitchRise === null)
    return {
      ...base,
      message: 'Roof slope needs to be confirmed before we can calculate a preliminary price.',
    };
  const calculatedArea = calculateRoofSurfaceArea(property.footprintSqFt, pitchRise);
  if (calculatedArea === null) return base;
  const measuredSurface =
    material !== 'flat-roofing' &&
    property.roofAreaSqFt !== null &&
    (selection.data.pitchRise === undefined || selection.data.pitchRise === property.pitchRise);
  const roofAreaSqFt = measuredSurface ? property.roofAreaSqFt : calculatedArea;
  const assumptions = [
    ...property.assumptions,
    measuredSurface
      ? 'Roof surface area uses the supplied roof measurement.'
      : `Roof surface area assumes a uniform ${pitchRise}:12 slope across the mapped footprint.`,
    'The final scope and price require a professional inspection. No inspection is booked by this estimate.',
  ];
  const pricing = roofMaterialPricing(material, env);
  const rate = pricing?.rate;
  const flatReview = flatRoofReviewReason({
    material,
    footprints: [property.footprint],
    pitchRises: [pitchRise],
    footprintSqFt: property.footprintSqFt,
    confidence: property.confidence,
    maxAreaSqFt: pricing?.maxAreaSqFt ?? 10_000,
  });
  if (flatReview) return { ...base, roofAreaSqFt, assumptions, message: flatReview };
  if (!rate)
    return {
      ...base,
      roofAreaSqFt,
      assumptions,
      message:
        'Your roof information is saved. Our team will confirm materials and pricing with you.',
    };
  const billableArea = roofAreaSqFt! * (1 + rate.wastePercent / 100);
  const priceLow = Math.floor((billableArea * rate.lowPerSqFt) / 100) * 100;
  const priceHigh = Math.ceil((billableArea * rate.highPerSqFt) / 100) * 100;
  if (
    !Number.isFinite(priceLow) ||
    !Number.isFinite(priceHigh) ||
    priceLow < 100 ||
    priceHigh < priceLow
  )
    return base;
  return {
    ...base,
    status: 'completed',
    roofAreaSqFt,
    pitchRise,
    wastePercent: rate.wastePercent,
    priceLow,
    priceHigh,
    confidence: measuredSurface ? property.confidence : 'medium',
    assumptions: [
      ...assumptions,
      ...(pricing?.provisional
        ? [
            'Flat roofing uses provisional preview rates that have not been approved by the contractor for production.',
          ]
        : []),
      material === 'flat-roofing'
        ? 'The flat-roof installed rate includes labor and material allowance; no separate labor charge or extra waste percentage is added. Roof slope multiplier: 1.0.'
        : `The material allowance includes ${rate.wastePercent}% waste.`,
      'Repairs or additional work discovered during inspection may change the final price.',
    ],
    pricingVersion: pricing!.version,
    ...(material === 'flat-roofing'
      ? { pricingApproval: pricing!.provisional ? ('provisional' as const) : ('approved' as const) }
      : {}),
    message:
      'Your free preliminary estimate is ready. A professional inspection is needed to confirm the roof, scope and price.',
  };
}
