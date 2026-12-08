import { z } from 'zod';
import type {
  DataAttribution,
  PropertyCoordinates,
  RoofBuildingCandidate,
  RoofImagery,
} from './estimator-contract';
import { footprintAreaSqFt } from './roof-estimate';
import { publicRasterNativeZoom } from './public-roof-imagery';

export type PublicRoofCandidate = RoofBuildingCandidate & {
  sourceId: 'txgio-2026' | 'hgac-2018' | 'fema-usa-structures';
  sourceLabel: string;
  sourceUrl: string;
  sourceYear: number | null;
  outlineKind: 'unknown';
};

export type PublicRoofDataOptions = {
  fetchImpl?: typeof fetch;
  radiusMeters?: number;
  acceptCandidates?: (candidates: PublicRoofCandidate[]) => boolean | 'stop';
};

export type PublicRoofDataResult = {
  status: 'available' | 'unavailable';
  candidates: PublicRoofCandidate[];
  attribution: DataAttribution[];
  assumptions: string[];
  message: string;
};

const USDA_IMAGERY_URL =
  'https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer';
const currentYear = new Date().getUTCFullYear();
const datedTexasNaip = `Category = 1 AND ST = 'TX' AND year_ts >= 1900 AND year_ts <= ${currentYear} AND QQDATE IS NOT NULL`;

function imageryTiles(sourceUrl: string, mosaicRule: Record<string, unknown>) {
  return [
    `${sourceUrl}/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=512,512&format=jpg&compressionQuality=90&interpolation=RSP_BilinearInterpolation&bandIds=0,1,2&f=image&mosaicRule=` +
      encodeURIComponent(JSON.stringify(mosaicRule)),
  ];
}

// This service mixes providers. Keep the older fallback strictly USDA-only.
export const LEGACY_PUBLIC_ROOF_IMAGERY: RoofImagery = {
  id: 'usgs-conus-ortho',
  label: 'USDA NAIP aerial imagery via USGS',
  tiles: imageryTiles(
    'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer',
    { where: "agency = 'USDA'" },
  ),
  attribution: 'USDA, USGS The National Map: Orthoimagery',
  sourceUrl: 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer',
  acquisitionYear: null,
  maxNativeZoom: 17,
  tileSize: 512,
};

export const PUBLIC_ROOF_IMAGERY: RoofImagery = {
  id: 'usda-current-naip',
  label: 'USDA NAIP aerial imagery',
  tiles: imageryTiles(USDA_IMAGERY_URL, {
    where: datedTexasNaip,
    mosaicMethod: 'esriMosaicAttribute',
    sortField: 'QQDATE',
    sortValue: `${currentYear}/12/31`,
    ascending: true,
    mosaicOperation: 'MT_FIRST',
  }),
  attribution: 'USDA Farm Production and Conservation — NAIP',
  sourceUrl: USDA_IMAGERY_URL,
  acquisitionYear: null,
  maxNativeZoom: 17,
  tileSize: 512,
  fallback: LEGACY_PUBLIC_ROOF_IMAGERY,
};

type PublicSource = {
  id: PublicRoofCandidate['sourceId'];
  label: string;
  url: string;
  fields: string;
  sourceYear: number | null;
  attribution: DataAttribution[];
  assumption: string;
};

const PUBLIC_SOURCES: readonly PublicSource[] = [
  {
    id: 'txgio-2026',
    label: 'Texas Geographic Information Office building footprints',
    url: 'https://feature.geographic.texas.gov/arcgis/rest/services/Buidlings/TxGIO_Building_Footprints/MapServer/0',
    fields: 'objectid,sourceyear,sourcetype,collname',
    sourceYear: null,
    attribution: [
      {
        label: 'Texas Geographic Information Office — CC0-1.0',
        url: 'https://data.geographic.texas.gov/?c=f60f199e-055e-4c8e-954e-7bf11f493c24',
      },
    ],
    assumption:
      'Texas public lidar building outlines may be generalized or incomplete; verify the boundary against the aerial image.',
  },
  {
    id: 'hgac-2018',
    label: 'Houston-Galveston Area Council lidar building footprints',
    url: 'https://www.gis.hctx.net/arcgishcpid/rest/services/HCFCD/Building_Footprints_2018/MapServer/0',
    fields: 'OBJECTID,GeomType',
    sourceYear: 2018,
    attribution: [
      {
        label: 'Houston-Galveston Area Council; Esri — 2018 lidar building footprints',
        url: 'https://www.gis.hctx.net/arcgishcpid/rest/services/HCFCD/Building_Footprints_2018/MapServer/0',
      },
    ],
    assumption:
      'These public building outlines come from 2018 lidar and may not show later construction or roof changes.',
  },
  {
    id: 'fema-usa-structures',
    label: 'FEMA and ORNL USA Structures building footprints',
    url: 'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0',
    fields: 'OBJECTID,OCC_CLS,PRIM_OCC,OUTBLDG',
    sourceYear: null,
    attribution: [
      {
        label: 'FEMA, Oak Ridge National Laboratory; Esri — USA Structures (CC BY 4.0)',
        url: 'https://www.arcgis.com/home/item.html?id=0ec8512ad21e4bb987d7e848d14e7e24',
      },
      {
        label: 'Creative Commons Attribution 4.0',
        url: 'https://creativecommons.org/licenses/by/4.0/',
      },
    ],
    assumption:
      'USA Structures supplies independent approximate building footprints, spatially filtered and reprojected for this view. Coverage, acquisition date and current roof edges are not guaranteed; confirm the highlighted outline.',
  },
];

const coordinateSchema = z
  .object({
    latitude: z.number().finite().min(-85).max(85),
    longitude: z.number().finite().min(-180).max(180),
  })
  .strict();
const geojsonPositionSchema = z.tuple([
  z.number().finite().min(-180).max(180),
  z.number().finite().min(-85).max(85),
]);
const ringSchema = z.array(geojsonPositionSchema).min(4).max(500);
const polygonSchema = z.array(ringSchema).length(1);
const featureSchema = z.object({
  type: z.literal('Feature'),
  id: z.union([z.number().int().nonnegative(), z.string().min(1).max(80)]).optional(),
  properties: z.record(z.string(), z.unknown()).nullable().optional(),
  geometry: z.discriminatedUnion('type', [
    z.object({ type: z.literal('Polygon'), coordinates: polygonSchema }),
    z.object({
      type: z.literal('MultiPolygon'),
      coordinates: z.array(polygonSchema).min(1).max(20),
    }),
  ]),
});
const collectionSchema = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(z.unknown()).max(200),
  exceededTransferLimit: z.boolean().optional(),
});

const MAX_RESPONSE_BYTES = 2_000_000;
const MAX_CANDIDATES = 200;
class IncompleteBuildingCollection extends Error {}
const METERS_PER_LATITUDE_DEGREE = (6_371_008.8 * Math.PI) / 180;

function copyImagery(imagery: RoofImagery): RoofImagery {
  return {
    ...imagery,
    tiles: [...imagery.tiles],
    ...(imagery.fallback ? { fallback: copyImagery(imagery.fallback) } : {}),
  };
}

/** Resolve current USDA imagery without sending contact information. */
export async function publicRoofImagery(
  coordinates: PropertyCoordinates,
  { fetchImpl = fetch }: Pick<PublicRoofDataOptions, 'fetchImpl'> = {},
): Promise<RoofImagery> {
  const fallback = copyImagery(PUBLIC_ROOF_IMAGERY);
  const parsed = coordinateSchema.safeParse(coordinates);
  if (!parsed.success) return fallback;
  // One aggregate deadline covers both current-catalog and raster-info calls.
  const signal = AbortSignal.timeout(8_000);
  const form = new URLSearchParams({
    f: 'json',
    where: datedTexasNaip,
    geometry: JSON.stringify({
      x: parsed.data.longitude,
      y: parsed.data.latitude,
      spatialReference: { wkid: 4326 },
    }),
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'OBJECTID,year_ts,ST,QQDATE',
    returnGeometry: 'false',
    resultRecordCount: '1',
    orderByFields: 'year_ts DESC,QQDATE DESC,OBJECTID DESC',
  });
  try {
    const response = await fetchImpl(`${USDA_IMAGERY_URL}/query`, {
      method: 'POST',
      body: form,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      signal,
    });
    const data = z
      .object({
        features: z
          .array(
            z.object({
              attributes: z.object({
                OBJECTID: z.number().int().positive(),
                year_ts: z.number().int().min(1900).max(currentYear),
                ST: z.literal('TX'),
                QQDATE: z.number().finite().nonnegative(),
              }),
            }),
          )
          .length(1),
      })
      .parse(await readBoundedJson(response));
    const image = data.features[0].attributes;
    const acquired = new Date(image.QQDATE);
    if (
      !Number.isFinite(acquired.getTime()) ||
      acquired.getUTCFullYear() !== image.year_ts ||
      acquired.getTime() > Date.now()
    )
      throw new Error('Invalid USDA image acquisition date.');

    let resolutionMeters: number | undefined;
    try {
      const infoResponse = await fetchImpl(`${USDA_IMAGERY_URL}/${image.OBJECTID}/info?f=json`, {
        headers: { Accept: 'application/json' },
        redirect: 'error',
        cache: 'no-store',
        signal,
      });
      const info = z
        .object({
          pixelSizeX: z.number().finite().min(0.05).max(10),
          pixelSizeY: z.number().finite().min(0.05).max(10),
          extent: z.object({
            spatialReference: z.object({
              wkid: z.number().int().optional(),
              latestWkid: z.number().int().optional(),
            }),
          }),
        })
        .parse(await readBoundedJson(infoResponse));
      const wkid = info.extent.spatialReference.latestWkid ?? info.extent.spatialReference.wkid;
      // These Texas UTM reference systems use meters. Geographic degrees and
      // unidentified foot units must never be reported as native meter GSD.
      if (
        wkid &&
        [26914, 26915, 32614, 32615].includes(wkid) &&
        Math.abs(info.pixelSizeX - info.pixelSizeY) < 0.001
      )
        resolutionMeters = Math.max(info.pixelSizeX, info.pixelSizeY);
    } catch {
      // Dated USDA imagery remains usable with a conservative native zoom.
    }
    return {
      ...fallback,
      id: `usda-current-naip-${image.OBJECTID}`,
      acquisitionYear: image.year_ts,
      acquisitionDate: acquired.toISOString().slice(0, 10),
      acquisitionScope: 'address-point',
      ...(resolutionMeters
        ? {
            resolutionMeters,
            maxNativeZoom: publicRasterNativeZoom(coordinates.latitude, resolutionMeters, 512),
          }
        : {}),
    };
  } catch {
    return legacyPublicRoofImagery(coordinates, { fetchImpl });
  }
}

async function legacyPublicRoofImagery(
  coordinates: PropertyCoordinates,
  { fetchImpl = fetch }: Pick<PublicRoofDataOptions, 'fetchImpl'> = {},
): Promise<RoofImagery> {
  const fallback = copyImagery(LEGACY_PUBLIC_ROOF_IMAGERY);
  const parsed = coordinateSchema.safeParse(coordinates);
  if (!parsed.success) return fallback;
  const form = new URLSearchParams({
    f: 'json',
    where: "Category = 1 AND agency = 'USDA'",
    geometry: JSON.stringify({
      x: parsed.data.longitude,
      y: parsed.data.latitude,
      spatialReference: { wkid: 4326 },
    }),
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'OBJECTID,Year,acquisition_date,resolution_value,resolution_units,agency',
    returnGeometry: 'false',
    resultRecordCount: '1',
    orderByFields: 'Year DESC,acquisition_date DESC,OBJECTID DESC',
  });
  try {
    const response = await fetchImpl(`${LEGACY_PUBLIC_ROOF_IMAGERY.sourceUrl}/query`, {
      method: 'POST',
      body: form,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(4_000),
    });
    const data = z
      .object({
        features: z
          .array(
            z.object({
              attributes: z.object({
                OBJECTID: z.number().int().positive(),
                Year: z.number().int().min(1900).max(new Date().getUTCFullYear()),
                agency: z.literal('USDA'),
                acquisition_date: z.number().finite().nullable().optional(),
                resolution_value: z.number().finite().positive().nullable().optional(),
                resolution_units: z.string().max(30).nullable().optional(),
              }),
            }),
          )
          .length(1),
      })
      .parse(await readBoundedJson(response));
    const image = data.features[0].attributes;
    const date =
      image.acquisition_date === null || image.acquisition_date === undefined
        ? null
        : new Date(image.acquisition_date);
    const acquisitionDate =
      date && Number.isFinite(date.getTime()) && date.getUTCFullYear() === image.Year
        ? date.toISOString().slice(0, 10)
        : undefined;
    // Do not guess whether an unidentified foot unit is international/survey.
    const resolutionMeters =
      image.resolution_units?.trim().toUpperCase() === 'METER' &&
      image.resolution_value !== null &&
      image.resolution_value !== undefined &&
      image.resolution_value >= 0.05 &&
      image.resolution_value <= 10
        ? image.resolution_value
        : undefined;
    const tile = new URL(LEGACY_PUBLIC_ROOF_IMAGERY.tiles[0]);
    tile.searchParams.set(
      'mosaicRule',
      JSON.stringify({
        where: "Category = 1 AND agency = 'USDA'",
        mosaicMethod: 'esriMosaicAttribute',
        sortField: 'acquisition_date',
        sortValue: `${currentYear}/12/31`,
        ascending: true,
        mosaicOperation: 'MT_FIRST',
      }),
    );
    return {
      ...fallback,
      id: `usda-naip-${image.OBJECTID}`,
      // URLSearchParams escapes braces, but MapLibre needs the literal token.
      tiles: [tile.href.replace('%7Bbbox-epsg-3857%7D', '{bbox-epsg-3857}')],
      acquisitionYear: image.Year,
      acquisitionScope: 'address-point',
      ...(acquisitionDate ? { acquisitionDate } : {}),
      ...(resolutionMeters
        ? {
            resolutionMeters,
            maxNativeZoom: publicRasterNativeZoom(coordinates.latitude, resolutionMeters, 512),
          }
        : {}),
    };
  } catch {
    // Unknown metadata stays unknown; the permitted default remains usable.
    return fallback;
  }
}

function centerOfRing(footprint: PropertyCoordinates[]): PropertyCoordinates {
  const points = footprint.slice(0, -1);
  return {
    latitude: points.reduce((sum, point) => sum + point.latitude, 0) / points.length,
    longitude: points.reduce((sum, point) => sum + point.longitude, 0) / points.length,
  };
}

function nearby(point: PropertyCoordinates, origin: PropertyCoordinates, radius: number) {
  const cosine = Math.cos((origin.latitude * Math.PI) / 180);
  return (
    Math.hypot(
      (point.latitude - origin.latitude) * METERS_PER_LATITUDE_DEGREE,
      (point.longitude - origin.longitude) * METERS_PER_LATITUDE_DEGREE * cosine,
    ) <= radius
  );
}

async function readBoundedJson(response: Response): Promise<unknown> {
  if (!response.ok || !response.body)
    throw new Error('Public building information is unavailable.');
  if (Number(response.headers.get('content-length')) > MAX_RESPONSE_BYTES)
    throw new IncompleteBuildingCollection(
      'Public building collection exceeds the response limit.',
    );
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new IncompleteBuildingCollection(
          'Public building collection exceeds the response limit.',
        );
      }
      parts.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const buffer = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    buffer.set(part, offset);
    offset += part.byteLength;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
}

async function querySource(
  source: PublicSource,
  origin: PropertyCoordinates,
  radius: number,
  fetchImpl: typeof fetch,
): Promise<PublicRoofCandidate[]> {
  const latitudeDelta = radius / METERS_PER_LATITUDE_DEGREE;
  const longitudeDelta = latitudeDelta / Math.cos((origin.latitude * Math.PI) / 180);
  const form = new URLSearchParams({
    f: 'geojson',
    where: '1=1',
    geometry: JSON.stringify({
      xmin: origin.longitude - longitudeDelta,
      ymin: origin.latitude - latitudeDelta,
      xmax: origin.longitude + longitudeDelta,
      ymax: origin.latitude + latitudeDelta,
      spatialReference: { wkid: 4326 },
    }),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: source.fields,
    returnGeometry: 'true',
    returnZ: 'false',
    outSR: '4326',
    resultRecordCount: String(MAX_CANDIDATES),
    orderByFields: source.id === 'txgio-2026' ? 'objectid' : 'OBJECTID',
  });
  if (source.id === 'fema-usa-structures') {
    // This nationwide service's spatial index responds efficiently to a
    // bounded point-distance query; envelope queries can time out even for
    // a single street. Geometry remains independently sourced in either case.
    form.set(
      'geometry',
      JSON.stringify({
        x: origin.longitude,
        y: origin.latitude,
        spatialReference: { wkid: 4326 },
      }),
    );
    form.set('geometryType', 'esriGeometryPoint');
    form.set('distance', String(radius));
    form.set('units', 'esriSRUnit_Meter');
  }
  const response = await fetchImpl(`${source.url}/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/geo+json',
    },
    body: form,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
  });
  const raw = await readBoundedJson(response);
  if (
    raw &&
    typeof raw === 'object' &&
    (('exceededTransferLimit' in raw && raw.exceededTransferLimit === true) ||
      ('features' in raw && Array.isArray(raw.features) && raw.features.length >= MAX_CANDIDATES))
  )
    throw new IncompleteBuildingCollection(
      'A smaller area is required for this building collection.',
    );
  const data = collectionSchema.parse(raw);
  // A partial collection can hide the customer's roof. Do not silently claim
  // that a truncated set is the complete set of nearby buildings.
  if (data.exceededTransferLimit || data.features.length === MAX_CANDIDATES)
    throw new IncompleteBuildingCollection(
      'A smaller area is required for this building collection.',
    );
  const candidates: PublicRoofCandidate[] = [];
  for (const featureInput of data.features) {
    const parsed = featureSchema.safeParse(featureInput);
    if (!parsed.success) continue;
    const feature = parsed.data;
    const properties = feature.properties ?? {};
    const objectId = properties.objectid ?? properties.OBJECTID ?? feature.id;
    if (
      !['string', 'number'].includes(typeof objectId) ||
      !/^[A-Za-z0-9_-]{1,80}$/.test(String(objectId))
    )
      continue;
    const sourceYear = properties.sourceyear;
    const year =
      typeof sourceYear === 'number' &&
      Number.isInteger(sourceYear) &&
      sourceYear >= 1900 &&
      sourceYear <= new Date().getUTCFullYear()
        ? sourceYear
        : source.sourceYear;
    const polygons =
      feature.geometry.type === 'Polygon'
        ? [feature.geometry.coordinates]
        : feature.geometry.coordinates;
    for (const [index, polygon] of polygons.entries()) {
      const footprint = polygon[0].map(([longitude, latitude]) => ({ latitude, longitude }));
      const area = footprintAreaSqFt(footprint);
      if (!area || !footprint.some((point) => nearby(point, origin, radius * 1.5))) continue;
      if (footprint.some((point) => !nearby(point, origin, 750))) continue;
      candidates.push({
        id: `${source.id}:${objectId}:${index}`,
        coordinates: centerOfRing(footprint),
        footprint,
        footprintSqFt: area,
        sourceId: source.id,
        sourceLabel: source.label,
        sourceUrl: source.url,
        sourceYear: year,
        // Neither service promises that every ring is a surveyed wall edge or
        // a current roof edge. Do not automatically add an overhang allowance.
        outlineKind: 'unknown',
        ...(source.id === 'fema-usa-structures'
          ? {
              residentialUse:
                properties.OCC_CLS === 'Residential' &&
                properties.PRIM_OCC === 'Single Family Dwelling' &&
                ['', 'NO', 'N', '0'].includes(
                  String(properties.OUTBLDG ?? '')
                    .trim()
                    .toUpperCase(),
                )
                  ? ('single-family' as const)
                  : properties.OCC_CLS || properties.PRIM_OCC
                    ? ('other' as const)
                    : ('unavailable' as const),
            }
          : {}),
      });
    }
  }
  if (candidates.length > MAX_CANDIDATES)
    throw new IncompleteBuildingCollection(
      'A smaller area is required for this building collection.',
    );
  return candidates;
}

/** Server caller must save the lead and authorize its session first. */
export async function discoverPublicRoofCandidates(
  approximateCoordinates: PropertyCoordinates,
  { fetchImpl = fetch, radiusMeters = 150, acceptCandidates }: PublicRoofDataOptions = {},
): Promise<PublicRoofDataResult> {
  const parsed = coordinateSchema.safeParse(approximateCoordinates);
  const empty: PublicRoofDataResult = {
    status: 'unavailable',
    candidates: [],
    attribution: [],
    assumptions: [
      'The address point may be interpolated along the street; select your roof using the aerial image.',
      'Roof slope has not been measured. The slope you confirm is an assumption for this estimate.',
    ],
    message:
      'Choose your roof on the aerial image, or draw its outline if no building is highlighted.',
  };
  if (!parsed.success || !Number.isFinite(radiusMeters) || radiusMeters < 50 || radiusMeters > 200)
    return empty;
  let firstAvailable: PublicRoofDataResult | undefined;
  for (const source of PUBLIC_SOURCES) {
    try {
      const candidates = await querySource(source, parsed.data, radiusMeters, fetchImpl);
      if (!candidates.length) continue;
      const available: PublicRoofDataResult = {
        status: 'available',
        candidates,
        attribution: source.attribution,
        assumptions: [...empty.assumptions, source.assumption],
        message: 'Select your roof on the aerial image and check its outline before continuing.',
      };
      firstAvailable ??= available;
      // Nearby coverage does not establish that this provider includes the
      // requested house. Try each independent source against parcel evidence,
      // retaining separate collections so duplicate outlines cannot be selected.
      const decision = acceptCandidates?.(candidates);
      if (!acceptCandidates || decision === true || decision === 'stop') return available;
    } catch (error) {
      // A sparse fallback must not conceal known missing records/structures.
      if (error instanceof IncompleteBuildingCollection) return firstAvailable ?? empty;
      // The next explicitly licensed public source may cover this location.
      // Never return provider errors, customer details or fabricated geometry.
    }
  }
  return firstAvailable ?? empty;
}
