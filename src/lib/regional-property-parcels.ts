import { z } from 'zod';
import type { NormalizedPropertyAddress } from './authoritative-property-match';
import type { PropertyAddress, PropertyCoordinates } from './estimator-contract';

export const FBCAD_PUBLIC_PARCELS_URL =
  'https://services2.arcgis.com/D4saGHECICkCeoJm/ArcGIS/rest/services/FBCAD_Public_Data/FeatureServer/0';
export const HOUSTON_TRICOUNTY_PARCELS_URL =
  'https://geohwp.houstontx.gov/arcgis/rest/services/03_BaseData_External/Parcels_Current/FeatureServer/2';

export type RegionalParcelRecord = {
  id: string;
  rings: number[][][];
  sourceId: 'fbcad' | 'houston-tricounty';
  sourceUrl: string;
  sourceLabel: string;
  county: string;
  address: NormalizedPropertyAddress;
  residential: boolean | null;
};

export type RegionalParcelResult = {
  status: 'matched' | 'ambiguous' | 'unavailable';
  parcel?: RegionalParcelRecord;
  reason: string;
};

type NormalizeAddress = (address: PropertyAddress) => NormalizedPropertyAddress | null;
type Source = {
  id: RegionalParcelRecord['sourceId'];
  url: string;
  label: string;
  fields: string;
};
const sources: Record<Source['id'], Source> = {
  fbcad: {
    id: 'fbcad',
    url: FBCAD_PUBLIC_PARCELS_URL,
    label: 'Fort Bend Central Appraisal District — approximate public parcels',
    fields:
      'OBJECTID,QUICKREFID,PROPNUMBER,SITUS,SITUSSNO,SITUSPRDIR,SITUSSNM,SITUSPODIR,SITUSSTP,SITUSAPT,Land_State_Code,Building_SPTB_Code',
  },
  'houston-tricounty': {
    id: 'houston-tricounty',
    url: HOUSTON_TRICOUNTY_PARCELS_URL,
    label: 'City of Houston; county appraisal districts — approximate tri-county parcels',
    fields: 'OBJECTID,PARCEL_ID,ADDRESS,CITY,ZIP_CODE,COUNTY,STATECLASS,UNITS,STACKEDNUM,DUPLICATE',
  },
};
const MAX_RECORDS = 16;
const MAX_BYTES = 1_000_000;
class IncompleteParcelCollection extends Error {}
const position = z.tuple([
  z.number().finite().min(-107).max(-93),
  z.number().finite().min(25).max(37),
]);
const ringsSchema = z.array(z.array(position).min(4).max(500)).min(1).max(8);
const coordinatesSchema = z.object({
  longitude: z.number().finite().min(-107).max(-93),
  latitude: z.number().finite().min(25).max(37),
});
const collectionSchema = z.object({
  features: z
    .array(z.object({ attributes: z.record(z.string(), z.unknown()), geometry: z.unknown() }))
    .max(MAX_RECORDS),
  spatialReference: z.object({ wkid: z.literal(4326) }).optional(),
});

function text(value: unknown) {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}
function countyName(value: unknown) {
  const county = text(value)
    .toUpperCase()
    .replace(/\s+COUNTY$/, '')
    .replace(/\s+/g, ' ');
  return county === 'FORTBEND' ? 'FORT BEND' : county;
}
function sameStreet(a: NormalizedPropertyAddress, b: NormalizedPropertyAddress) {
  return a.number === b.number && a.numberSuffix === b.numberSuffix && a.street === b.street;
}

/** Prefer real situs location fields, including a ZIP embedded in the full situs. */
function situsAddress(
  value: unknown,
  city: unknown,
  postalCode: unknown,
  normalize: NormalizeAddress,
) {
  const raw = text(value);
  const location = raw.match(/^(.+?),\s*(.+?),?\s+TX\s+(\d{5})(?:-\d{4})?\s*$/i);
  const suppliedZip = text(postalCode).match(/^(\d{5})(?:-?\d{4})?$/)?.[1];
  if (location && suppliedZip && location[3] !== suppliedZip) return null;
  const zip = suppliedZip ?? location?.[3];
  const place = text(city) || location?.[2].replace(/,\s*$/, '');
  if (!zip || !place) return null;
  return normalize({
    line1: location?.[1] ?? raw,
    city: place,
    postalCode: zip,
    state: 'TX',
  });
}

async function boundedCollection(response: Response, signal: AbortSignal) {
  if (Number(response.headers.get('content-length')) > MAX_BYTES)
    throw new IncompleteParcelCollection();
  if (!response.ok || !response.body) throw new Error('Parcel source unavailable.');
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new IncompleteParcelCollection();
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  signal.throwIfAborted();
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  const raw: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (
    raw &&
    typeof raw === 'object' &&
    (('exceededTransferLimit' in raw && raw.exceededTransferLimit === true) ||
      ('features' in raw && Array.isArray(raw.features) && raw.features.length >= MAX_RECORDS))
  )
    throw new IncompleteParcelCollection();
  return collectionSchema.parse(raw).features;
}

async function query(
  source: Source,
  address: NormalizedPropertyAddress,
  point: PropertyCoordinates,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
) {
  const house = `${address.number}${address.numberSuffix}`;
  const params = new URLSearchParams({
    f: 'json',
    where: source.id === 'fbcad' ? `SITUSSNO = '${house}'` : `UPPER(ADDRESS) LIKE '${house} %'`,
    geometry: JSON.stringify({
      x: point.longitude,
      y: point.latitude,
      spatialReference: { wkid: 4326 },
    }),
    geometryType: 'esriGeometryPoint',
    spatialRel: 'esriSpatialRelIntersects',
    inSR: '4326',
    outSR: '4326',
    outFields: source.fields,
    returnGeometry: 'true',
    returnZ: 'false',
    returnM: 'false',
    resultRecordCount: String(MAX_RECORDS),
    orderByFields: 'OBJECTID',
  });
  // The City endpoint currently serves bounded GET queries quickly but stalls
  // on equivalent POSTs. Only a public house number and point go to the source.
  return boundedCollection(
    await fetchImpl(`${source.url}/query?${params}`, {
      headers: { Accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      signal,
    }),
    signal,
  );
}

/** The caller must supply a trusted saved address point, then validate all parcel rings and point containment. */
export async function lookupRegionalPropertyParcel({
  address,
  addressPoint,
  normalizeAddress,
  fetchImpl = fetch,
  signal: callerSignal,
}: {
  address: NormalizedPropertyAddress;
  addressPoint: { coordinates: PropertyCoordinates; county: string };
  normalizeAddress: NormalizeAddress;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}): Promise<RegionalParcelResult> {
  const unavailable: RegionalParcelResult = {
    status: 'unavailable',
    reason: 'No complete matching regional parcel record is available.',
  };
  const county = countyName(addressPoint.county);
  if (
    !address ||
    !['FORT BEND', 'MONTGOMERY', 'HARRIS'].includes(county) ||
    !coordinatesSchema.safeParse(addressPoint.coordinates).success ||
    !/^\d{1,9}$/.test(address.number) ||
    !/^[A-Z]?$/.test(address.numberSuffix) ||
    !/^\d{5}$/.test(address.postalCode)
  )
    return unavailable;
  const deadline = AbortSignal.timeout(8_000);
  const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
  const selectedSources =
    county === 'FORT BEND'
      ? [sources.fbcad, sources['houston-tricounty']]
      : [sources['houston-tricounty']];
  for (const source of selectedSources) {
    if (signal.aborted) break;
    try {
      const sourceSignal = AbortSignal.any([signal, AbortSignal.timeout(4_000)]);
      const rows = await query(source, address, addressPoint.coordinates, fetchImpl, sourceSignal);
      const matches: RegionalParcelRecord[] = [];
      for (const row of rows) {
        const a = row.attributes;
        const ambiguous = () => ({
          status: 'ambiguous' as const,
          reason: 'Regional parcel records conflict or require a manual property check.',
        });
        const structured =
          source.id === 'fbcad'
            ? [a.SITUSSNO, a.SITUSPRDIR, a.SITUSSNM, a.SITUSSTP, a.SITUSPODIR]
            : null;
        const parts = structured
          ? normalizeAddress({
              line1: structured.map(text).filter(Boolean).join(' '),
              city: address.city,
              postalCode: address.postalCode,
              state: 'TX',
            })
          : null;
        if (structured) {
          if (!parts || !sameStreet(parts, address)) continue;
          if (text(a.SITUSAPT)) return ambiguous();
        }
        const normalized = situsAddress(
          source.id === 'fbcad' ? a.SITUS : a.ADDRESS,
          source.id === 'fbcad' ? undefined : a.CITY,
          source.id === 'fbcad' ? undefined : a.ZIP_CODE,
          normalizeAddress,
        );
        if (!normalized || !sameStreet(normalized, address)) continue;
        const exactPostalCode = normalized.postalCode === address.postalCode;
        // ZIP metadata can differ between addressing authorities. The prefix
        // only bounds this Montgomery policy; identity still needs the unique
        // exact-point parcel, full street/city, A1 classification and the
        // caller's independent interior/roof checks. Never change the lead ZIP.
        const montgomeryPostalDiscrepancy =
          source.id === 'houston-tricounty' &&
          county === 'MONTGOMERY' &&
          normalized.city === address.city &&
          /^773\d{2}$/.test(normalized.postalCode) &&
          /^773\d{2}$/.test(address.postalCode);
        if (!exactPostalCode && !montgomeryPostalDiscrepancy) continue;
        if (!exactPostalCode && rows.length !== 1) return ambiguous();
        if (source.id === 'houston-tricounty' && countyName(a.COUNTY) !== county)
          return ambiguous();
        if (source.id === 'fbcad' && (!parts || !sameStreet(parts, normalized))) return ambiguous();
        const geometry = z.object({ rings: ringsSchema }).safeParse(row.geometry);
        const id = text(source.id === 'fbcad' ? a.PROPNUMBER : a.PARCEL_ID);
        if (!geometry.success || !/^[A-Za-z0-9][A-Za-z0-9 _./:-]{0,79}$/.test(id))
          return ambiguous();
        const classes =
          source.id === 'fbcad'
            ? [a.Building_SPTB_Code, a.Land_State_Code].map(text).filter(Boolean)
            : [text(a.STATECLASS)].filter(Boolean);
        const singleParcelTopology =
          source.id === 'fbcad' ||
          ([0, 1, '0', '1'].some((value) => value === a.STACKEDNUM) &&
            ['', 'NO', 'N', '0'].includes(text(a.DUPLICATE).toUpperCase()) &&
            ['', '0', '1'].includes(text(a.UNITS)));
        const residential = !singleParcelTopology
          ? false
          : classes.length
            ? classes.every((value) => value.toUpperCase() === 'A1')
            : null;
        if (!exactPostalCode && (residential !== true || geometry.data.rings.length !== 1))
          return ambiguous();
        matches.push({
          id,
          rings: geometry.data.rings,
          sourceId: source.id,
          sourceUrl: source.url,
          sourceLabel: source.label,
          county,
          address: normalized,
          residential,
        });
      }
      if (matches.length > 1)
        return {
          status: 'ambiguous',
          reason: 'More than one regional parcel matches this address point.',
        };
      if (matches.length === 1)
        return {
          status: 'matched',
          parcel: matches[0],
          reason: 'Exact situs address matches the trusted address-point parcel.',
        };
    } catch (error) {
      if (error instanceof IncompleteParcelCollection)
        return { status: 'ambiguous', reason: 'The regional parcel collection is incomplete.' };
      // A second official source can supply a complete record during an outage.
    }
  }
  return unavailable;
}
