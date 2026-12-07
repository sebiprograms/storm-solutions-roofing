import type {
  PropertyAddress,
  PropertyCoordinates,
  RoofBuildingCandidate,
} from '../../src/lib/estimator-contract';
import { footprintAreaSqFt } from '../../src/lib/roof-estimate';
import { HCAD_PARCELS_URL, STRATMAP_ADDRESS_URL } from '../../src/lib/authoritative-property-match';

// Entirely synthetic addresses and geometry, unrelated to any customer property.
export const matchingAddress: PropertyAddress = {
  line1: '100 Test Oak Drive',
  city: 'Katy',
  state: 'TX',
  postalCode: '77449',
};
export const matchingOrigin: PropertyCoordinates = { latitude: 29.8, longitude: -95.7 };
export function matchingRing(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): PropertyCoordinates[] {
  return [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
    [x1, y1],
  ].map(([x, y]) => ({
    longitude: matchingOrigin.longitude + x,
    latitude: matchingOrigin.latitude + y,
  }));
}
export const matchingParcelRing = matchingRing(-0.0003, -0.0003, 0.0003, 0.0003);
export const matchingMainRing = matchingRing(-0.00007, -0.00008, 0.00007, 0.00008);
export const matchingGarageRing = matchingRing(0.00012, 0.00012, 0.00018, 0.00018);
export const matchingOtherRing = matchingRing(0.0004, -0.00008, 0.00054, 0.00008);

export function matchingCandidate(id: string, footprint = matchingMainRing): RoofBuildingCandidate {
  return {
    id: `hgac-2018:${id}:0`,
    coordinates: footprint[0],
    footprint,
    footprintSqFt: footprintAreaSqFt(footprint)!,
    sourceId: 'hgac-2018',
    sourceLabel: 'H-GAC lidar building footprints',
    sourceYear: 2018,
    sourceUrl:
      'https://www.gis.hctx.net/arcgishcpid/rest/services/HCFCD/Building_Footprints_2018/MapServer/0',
    outlineKind: 'unknown',
  };
}

export function matchingPointFeature(
  attributes: Record<string, unknown> = {},
  coordinates = matchingOrigin,
) {
  return {
    attributes: {
      objectid: 12,
      add_number: '100',
      addnum_suf: null,
      st_name: 'TEST OAK',
      st_postyp: 'DR',
      st_predir: null,
      st_posdir: null,
      full_addr: '100 TEST OAK DR',
      post_comm: 'KATY',
      post_code: '77449',
      state: 'TX',
      county: 'Harris',
      unit: null,
      building: null,
      date_acq: '2026-07-14',
      ...attributes,
    },
    geometry: { x: coordinates.longitude, y: coordinates.latitude },
  };
}
export function matchingParcelFeature(
  attributes: Record<string, unknown> = {},
  ring = matchingParcelRing,
) {
  return {
    attributes: {
      OBJECTID: 34,
      HCAD_NUM: '1234567890001',
      site_str_num: 100,
      site_str_num_sfx: '',
      site_str_name: 'TEST OAK',
      site_str_sfx: 'DR',
      site_str_pfx: '',
      site_str_sfx_dir: '',
      site_city: 'KATY',
      site_zip: '77449',
      state_class: 'A1',
      Stacked: 0,
      CONDO_FLAG: null,
      activeAccount_flag: 'Y',
      confidential_flag: '',
      ...attributes,
    },
    geometry: { rings: [ring.map((p) => [p.longitude, p.latitude])] },
  };
}

export function matchingResponse(features: unknown[], extra: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ spatialReference: { wkid: 4326 }, features, ...extra }), {
    headers: { 'Content-Type': 'application/json' },
  });
}

export function matchingSourceFetch({
  points = [matchingPointFeature()],
  parcels = [matchingParcelFeature()],
  inspect,
}: {
  points?: unknown[];
  parcels?: unknown[];
  inspect?: (input: string, init?: RequestInit) => void;
} = {}): typeof fetch {
  return async (input, init) => {
    const url = String(input);
    inspect?.(url, init);
    if (url === `${STRATMAP_ADDRESS_URL}/query`) return matchingResponse(points);
    if (url === `${HCAD_PARCELS_URL}/query`) return matchingResponse(parcels);
    throw new Error('Unexpected geographic endpoint.');
  };
}
