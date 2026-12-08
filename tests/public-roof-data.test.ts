import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  discoverPublicRoofCandidates,
  LEGACY_PUBLIC_ROOF_IMAGERY,
  PUBLIC_ROOF_IMAGERY,
  publicRoofImagery,
} from '../src/lib/public-roof-data';
import { publicRasterNativeZoom, publicRasterView } from '../src/lib/public-roof-imagery';
import type { PropertyCoordinates } from '../src/lib/estimator-contract';

// Synthetic network fixtures exercise the real adapter without provider calls.
const origin: PropertyCoordinates = { latitude: 29.85, longitude: -95.72 };
const ring = [
  [-95.7201, 29.8499],
  [-95.7199, 29.8499],
  [-95.7199, 29.8501],
  [-95.7201, 29.8501],
  [-95.7201, 29.8499],
];
const feature = (id = 123) => ({
  type: 'Feature',
  id,
  properties: { objectid: id, sourceyear: 2024, slope_hl: 0.25, chkpolyv_: 99 },
  geometry: { type: 'Polygon', coordinates: [ring] },
});
const json = (features: unknown[], extra: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ type: 'FeatureCollection', features, ...extra }), {
    headers: { 'Content-Type': 'application/geo+json' },
  });

test('public discovery returns complete selectable outlines and fixed bounded POST requests', async () => {
  let requests = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    requests++;
    assert.equal(
      String(input),
      'https://feature.geographic.texas.gov/arcgis/rest/services/Buidlings/TxGIO_Building_Footprints/MapServer/0/query',
    );
    assert.equal(init?.method, 'POST');
    assert.equal(init?.redirect, 'error');
    assert.equal(init?.cache, 'no-store');
    assert.ok(init?.signal);
    const form = new URLSearchParams(String(init?.body));
    assert.equal(form.get('outSR'), '4326');
    assert.equal(form.get('returnZ'), 'false');
    assert.equal(form.get('resultRecordCount'), '200');
    assert.equal(form.get('geometryType'), 'esriGeometryEnvelope');
    assert.equal(form.get('outFields')?.includes('slope_hl'), false);
    const box = JSON.parse(form.get('geometry')!);
    assert.ok(box.xmax - box.xmin < 0.004);
    assert.ok(box.ymax - box.ymin < 0.003);
    return json([feature(123), feature(124)]);
  };
  const result = await discoverPublicRoofCandidates(origin, { fetchImpl });
  assert.equal(requests, 1);
  assert.equal(result.status, 'available');
  assert.equal(result.candidates.length, 2);
  assert.equal(result.candidates[0].id, 'txgio-2026:123:0');
  assert.equal(result.candidates[0].sourceYear, 2024);
  assert.equal(result.candidates[0].outlineKind, 'unknown');
  assert.ok(result.candidates[0].footprintSqFt > 4_000);
  assert.deepEqual(result.candidates[0].footprint[0], {
    longitude: ring[0][0],
    latitude: ring[0][1],
  });
  assert.equal('pitchRise' in result.candidates[0], false);
  assert.match(result.attribution[0].label, /CC0/);
  assert.match(result.assumptions.join(' '), /slope.*assumption/i);
});

test('missing statewide coverage falls back to acknowledged 2018 H-GAC data', async () => {
  const urls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    urls.push(String(input));
    if (urls.length === 1) return json([]);
    return json([
      {
        ...feature(),
        properties: { OBJECTID: 991, GeomType: 'Small' },
      },
    ]);
  };
  const result = await discoverPublicRoofCandidates(origin, { fetchImpl });
  assert.equal(urls.length, 2);
  assert.match(urls[1], /www\.gis\.hctx\.net\/.*Building_Footprints_2018/);
  assert.equal(result.candidates[0].id, 'hgac-2018:991:0');
  assert.equal(result.candidates[0].sourceYear, 2018);
  assert.match(result.attribution[0].label, /Houston-Galveston Area Council/);
  assert.match(result.assumptions.join(' '), /2018/);
});

test('a source outage tries the public fallback and never exposes remote error details', async () => {
  let calls = 0;
  const result = await discoverPublicRoofCandidates(origin, {
    fetchImpl: async () => {
      calls++;
      return calls === 1
        ? new Response('private upstream details', { status: 503 })
        : json([feature()]);
    },
  });
  assert.equal(calls, 2);
  assert.equal(result.status, 'available');
  assert.equal(result.candidates[0].sourceId, 'hgac-2018');
  assert.equal(JSON.stringify(result).includes('private upstream details'), false);
});

test('FEMA coverage uses a bounded point query, attribution and no invented acquisition year', async () => {
  let calls = 0;
  const result = await discoverPublicRoofCandidates(origin, {
    radiusMeters: 75,
    fetchImpl: async (url, init) => {
      calls++;
      if (!String(url).includes('USA_Structures_View')) return json([]);
      const form = new URLSearchParams(String(init?.body));
      assert.equal(form.get('geometryType'), 'esriGeometryPoint');
      assert.equal(form.get('distance'), '75');
      assert.equal(form.get('units'), 'esriSRUnit_Meter');
      assert.equal(form.get('outFields'), 'OBJECTID,OCC_CLS,PRIM_OCC,OUTBLDG');
      assert.deepEqual(JSON.parse(form.get('geometry')!), {
        x: origin.longitude,
        y: origin.latitude,
        spatialReference: { wkid: 4326 },
      });
      return json([
        {
          ...feature(),
          properties: {
            OBJECTID: 99,
            PROD_DATE: 1723766400000,
            OCC_CLS: 'Residential',
            PRIM_OCC: 'Single Family Dwelling',
            OUTBLDG: 'No',
          },
        },
      ]);
    },
  });
  assert.equal(calls, 3);
  assert.equal(result.candidates[0].id, 'fema-usa-structures:99:0');
  assert.equal(result.candidates[0].sourceYear, null);
  assert.equal(result.candidates[0].residentialUse, 'single-family');
  assert.match(result.attribution.map((item) => item.label).join(' '), /FEMA.*CC BY 4.0/);
});

test('nearby outlines cannot suppress another source containing the matched property', async () => {
  const urls: string[] = [];
  const result = await discoverPublicRoofCandidates(origin, {
    acceptCandidates: (items) => items.some((item) => item.id === 'fema-usa-structures:3:0'),
    fetchImpl: async (url) => {
      urls.push(String(url));
      return json([feature(urls.length)]);
    },
  });
  assert.equal(urls.length, 3);
  assert.deepEqual(
    result.candidates.map((item) => item.id),
    ['fema-usa-structures:3:0'],
  );
  assert.match(result.attribution[0].label, /FEMA/);

  const unmatched = await discoverPublicRoofCandidates(origin, {
    acceptCandidates: () => false,
    fetchImpl: async () => json([feature(4)]),
  });
  assert.deepEqual(
    unmatched.candidates.map((item) => item.id),
    ['txgio-2026:4:0'],
  );
});

test('outages and missing outlines leave a manual tracing path without invented buildings', async () => {
  const result = await discoverPublicRoofCandidates(origin, {
    fetchImpl: async () => {
      throw new Error('secret upstream diagnostic');
    },
  });
  assert.equal(result.status, 'unavailable');
  assert.deepEqual(result.candidates, []);
  assert.match(result.message, /draw its outline/);
  assert.equal(JSON.stringify(result).includes('secret'), false);
});

test('known structural ambiguity and incomplete collections cannot be erased by sparse fallbacks', async () => {
  let calls = 0;
  const stopped = await discoverPublicRoofCandidates(origin, {
    acceptCandidates: () => 'stop',
    fetchImpl: async () => {
      calls++;
      return json([feature()]);
    },
  });
  assert.equal(calls, 1);
  assert.equal(stopped.candidates[0].sourceId, 'txgio-2026');
  calls = 0;
  const truncated = await discoverPublicRoofCandidates(origin, {
    acceptCandidates: () => false,
    fetchImpl: async () => {
      calls++;
      return calls === 1 ? json([feature()], { exceededTransferLimit: true }) : json([feature()]);
    },
  });
  assert.equal(calls, 1);
  assert.equal(truncated.candidates.length, 0);
});

test('invalid coordinates and excessive query radii never contact providers', async () => {
  const fetchImpl: typeof fetch = async () => {
    assert.fail('Invalid discovery input must not cause a network request.');
  };
  for (const coordinate of [
    { ...origin, latitude: Number.NaN },
    { ...origin, longitude: 181 },
    { ...origin, latitude: 90 },
  ]) {
    assert.equal(
      (await discoverPublicRoofCandidates(coordinate, { fetchImpl })).status,
      'unavailable',
    );
  }
  for (const radiusMeters of [0, 49, 201, Number.POSITIVE_INFINITY]) {
    assert.equal(
      (await discoverPublicRoofCandidates(origin, { fetchImpl, radiusMeters })).status,
      'unavailable',
    );
  }
});

test('unsupported, distant, open and intersecting polygons are rejected instead of simplified', async () => {
  const crossing = [ring[0], ring[2], ring[1], ring[3], ring[0]];
  const invalid = [
    { ...feature(), geometry: { type: 'Polygon', coordinates: [ring.slice(0, -1)] } },
    { ...feature(), geometry: { type: 'Polygon', coordinates: [crossing] } },
    { ...feature(), geometry: { type: 'Polygon', coordinates: [ring, ring] } },
    {
      ...feature(),
      geometry: { type: 'Polygon', coordinates: [ring.map(([x, y]) => [x + 0.1, y])] },
    },
  ];
  const result = await discoverPublicRoofCandidates(origin, {
    fetchImpl: async () => json(invalid),
  });
  assert.deepEqual(result.candidates, []);
});

test('multipart footprints retain each full supported ring and stable part identity', async () => {
  const result = await discoverPublicRoofCandidates(origin, {
    fetchImpl: async () =>
      json([
        {
          ...feature(),
          geometry: {
            type: 'MultiPolygon',
            coordinates: [[ring], [ring.map(([x, y]) => [x + 0.0004, y])]],
          },
        },
      ]),
  });
  assert.equal(result.candidates.length, 2);
  assert.equal(result.candidates[1].id, 'txgio-2026:123:1');
  assert.equal(result.candidates[1].footprint.length, ring.length);
});

test('partial collections and excessive payloads cannot masquerade as complete discovery', async () => {
  for (const response of [
    () => json([feature()], { exceededTransferLimit: true }),
    () => json(Array.from({ length: 200 }, (_, id) => feature(id))),
    () =>
      new Response('oversized upstream body', {
        headers: { 'Content-Length': '2000001' },
      }),
    () => new Response('x'.repeat(2_000_001)),
  ]) {
    assert.equal(
      (await discoverPublicRoofCandidates(origin, { fetchImpl: async () => response() })).candidates
        .length,
      0,
    );
  }
});

test('public aerial descriptors retain fixed credential-free USDA origins and explicit raster quality', () => {
  assert.equal(PUBLIC_ROOF_IMAGERY.id, 'usda-current-naip');
  assert.equal(PUBLIC_ROOF_IMAGERY.acquisitionYear, null);
  assert.equal(PUBLIC_ROOF_IMAGERY.maxNativeZoom, 17);
  assert.equal(new URL(PUBLIC_ROOF_IMAGERY.sourceUrl).host, 'apps.geo.fpac.usda.gov');
  assert.match(PUBLIC_ROOF_IMAGERY.attribution, /USDA/);
  assert.deepEqual(PUBLIC_ROOF_IMAGERY.fallback, LEGACY_PUBLIC_ROOF_IMAGERY);
  for (const imagery of [PUBLIC_ROOF_IMAGERY, LEGACY_PUBLIC_ROOF_IMAGERY]) {
    const url = new URL(imagery.tiles[0]);
    assert.match(imagery.tiles[0], /bbox=\{bbox-epsg-3857\}/);
    assert.equal(imagery.tileSize, 512);
    assert.equal(url.searchParams.get('size'), '512,512');
    assert.equal(url.searchParams.get('format'), 'jpg');
    assert.equal(url.searchParams.get('compressionQuality'), '90');
    assert.equal(url.searchParams.get('bboxSR'), '3857');
    assert.equal(url.searchParams.get('imageSR'), '3857');
    assert.equal(/token|api[_-]?key/i.test(imagery.tiles[0]), false);
  }
  const mosaic = JSON.parse(new URL(PUBLIC_ROOF_IMAGERY.tiles[0]).searchParams.get('mosaicRule')!);
  assert.match(mosaic.where, /Category = 1 AND ST = 'TX'/);
  assert.match(mosaic.where, /QQDATE IS NOT NULL/);
  assert.equal(mosaic.mosaicMethod, 'esriMosaicAttribute');
  assert.equal(mosaic.sortField, 'QQDATE');
  assert.equal(mosaic.ascending, true);
  assert.equal(mosaic.lockRasterIds, undefined);
});

const currentImage = {
  OBJECTID: 99,
  year_ts: 2024,
  ST: 'TX',
  QQDATE: Date.UTC(2024, 9, 13),
};
const rasterInfo = {
  pixelSizeX: 0.6,
  pixelSizeY: 0.6,
  extent: { spatialReference: { wkid: 26915 } },
};
const infoResponse = (value: unknown = rasterInfo) =>
  new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });

test('current USDA metadata verifies center acquisition and local meter GSD without clipping the mosaic', async () => {
  let requests = 0;
  let aggregateSignal: AbortSignal | undefined | null;
  const imagery = await publicRoofImagery(origin, {
    fetchImpl: async (input, init) => {
      requests++;
      assert.equal(init?.redirect, 'error');
      assert.equal(init?.cache, 'no-store');
      if (String(input).endsWith('/99/info?f=json')) {
        assert.equal(init?.signal, aggregateSignal);
        return infoResponse();
      }
      assert.equal(String(input), PUBLIC_ROOF_IMAGERY.sourceUrl + '/query');
      assert.equal(init?.method, 'POST');
      aggregateSignal = init?.signal;
      const form = new URLSearchParams(String(init?.body));
      assert.match(form.get('where')!, /ST = 'TX'/);
      assert.match(form.get('where')!, /year_ts >= 1900/);
      assert.equal(form.get('resultRecordCount'), '1');
      assert.equal(form.get('orderByFields'), 'year_ts DESC,QQDATE DESC,OBJECTID DESC');
      return json([{ attributes: currentImage }]);
    },
  });
  assert.equal(requests, 2);
  assert.equal(imagery.id, 'usda-current-naip-99');
  assert.equal(imagery.acquisitionYear, 2024);
  assert.equal(imagery.acquisitionDate, '2024-10-13');
  assert.equal(imagery.acquisitionScope, 'address-point');
  assert.equal(imagery.resolutionMeters, 0.6);
  assert.equal(imagery.maxNativeZoom, 17);
  assert.deepEqual(imagery.tiles, PUBLIC_ROOF_IMAGERY.tiles);
  assert.deepEqual(imagery.fallback, LEGACY_PUBLIC_ROOF_IMAGERY);
});

test('unavailable current USDA catalog falls back to validated older USDA-only metadata', async () => {
  let requests = 0;
  const imagery = await publicRoofImagery(origin, {
    fetchImpl: async (input, init) => {
      requests++;
      if (String(input).startsWith(PUBLIC_ROOF_IMAGERY.sourceUrl))
        return new Response('unavailable', { status: 503 });
      assert.equal(String(input), LEGACY_PUBLIC_ROOF_IMAGERY.sourceUrl + '/query');
      const form = new URLSearchParams(String(init?.body));
      assert.equal(form.get('where'), "Category = 1 AND agency = 'USDA'");
      return json([
        {
          attributes: {
            OBJECTID: 99,
            Year: 2022,
            agency: 'USDA',
            acquisition_date: Date.UTC(2022, 8, 13),
            resolution_value: 0.6,
            resolution_units: 'METER',
          },
        },
      ]);
    },
  });
  assert.equal(requests, 2);
  assert.equal(imagery.id, 'usda-naip-99');
  assert.equal(imagery.acquisitionYear, 2022);
  assert.equal(imagery.acquisitionDate, '2022-09-13');
  assert.equal(imagery.resolutionMeters, 0.6);
  assert.equal(imagery.maxNativeZoom, 17);
  assert.match(imagery.tiles[0], /\{bbox-epsg-3857\}/);
  assert.deepEqual(JSON.parse(new URL(imagery.tiles[0]).searchParams.get('mosaicRule')!), {
    where: "Category = 1 AND agency = 'USDA'",
    mosaicMethod: 'esriMosaicAttribute',
    sortField: 'acquisition_date',
    sortValue: `${new Date().getUTCFullYear()}/12/31`,
    ascending: true,
    mosaicOperation: 'MT_FIRST',
  });
});

test('missing, overview, foreign, conflicting and failed current metadata use the older permitted source', async () => {
  for (const response of [
    () => json([]),
    () => json([{ attributes: { ...currentImage, year_ts: null } }]),
    () => json([{ attributes: { ...currentImage, ST: 'CA' } }]),
    () => json([{ attributes: { ...currentImage, QQDATE: Date.UTC(2022, 0, 1) } }]),
    () => new Response('private provider diagnostic', { status: 500 }),
    () => new Response('x'.repeat(2_000_001)),
    () => new Response(JSON.stringify({ features: [] }), { status: 302 }),
  ]) {
    const imagery = await publicRoofImagery(origin, { fetchImpl: async () => response() });
    assert.deepEqual(imagery, LEGACY_PUBLIC_ROOF_IMAGERY);
    assert.notEqual(imagery.tiles, LEGACY_PUBLIC_ROOF_IMAGERY.tiles);
    assert.equal(imagery.acquisitionYear, null);
  }
});

test('ambiguous resolution units and conflicting dates are not converted or invented', async () => {
  const imagery = await publicRoofImagery(origin, {
    fetchImpl: async (input) =>
      String(input).startsWith(PUBLIC_ROOF_IMAGERY.sourceUrl)
        ? new Response('unavailable', { status: 503 })
        : json([
            {
              attributes: {
                OBJECTID: 2,
                Year: 2022,
                agency: 'USDA',
                acquisition_date: Date.UTC(2021, 0, 1),
                resolution_value: 2,
                resolution_units: 'FOOT',
              },
            },
          ]),
  });
  assert.equal(imagery.acquisitionYear, 2022);
  assert.equal(imagery.acquisitionDate, undefined);
  assert.equal(imagery.resolutionMeters, undefined);
});

test('current raster information never treats degree, foot, nonsquare or invalid pixel units as meter GSD', async () => {
  for (const info of [
    { ...rasterInfo, extent: { spatialReference: { wkid: 4326 } } },
    { ...rasterInfo, extent: { spatialReference: { wkid: 2278 } } },
    { ...rasterInfo, pixelSizeY: 1.2 },
    { ...rasterInfo, pixelSizeX: -0.6 },
    { error: { message: 'private diagnostics' } },
  ]) {
    const imagery = await publicRoofImagery(origin, {
      fetchImpl: async (input) =>
        String(input).endsWith('/query')
          ? json([{ attributes: currentImage }])
          : infoResponse(info),
    });
    assert.equal(imagery.acquisitionDate, '2024-10-13');
    assert.equal(imagery.resolutionMeters, undefined);
    assert.equal(imagery.maxNativeZoom, 17);
  }
});

test('failed current raster info retains the dated permitted image with conservative zoom', async () => {
  const imagery = await publicRoofImagery(origin, {
    fetchImpl: async (input) => {
      if (String(input).endsWith('/query')) return json([{ attributes: currentImage }]);
      throw new DOMException('Aborted', 'AbortError');
    },
  });
  assert.equal(imagery.id, 'usda-current-naip-99');
  assert.equal(imagery.resolutionMeters, undefined);
});

test('512px native source and camera limits preserve geography and bound excessive enlargement', () => {
  assert.equal(publicRasterNativeZoom(origin.latitude, 0.6, 256), 18);
  assert.equal(publicRasterNativeZoom(origin.latitude, 0.6, 512), 17);
  const current = publicRasterView(PUBLIC_ROOF_IMAGERY);
  const saved = publicRasterView({
    ...LEGACY_PUBLIC_ROOF_IMAGERY,
    tileSize: undefined,
    maxNativeZoom: 18,
  });
  assert.equal(current.maxCameraZoom, 18.5);
  assert.equal(saved.maxCameraZoom, current.maxCameraZoom);
  assert.equal(saved.initialZoom, current.initialZoom);
  // Four 256px tiles at source z18 span the same ground extent as one 512px
  // tile at z17. DPR affects displayed device pixels, never this geography.
  const circumferenceAtLatitude = 40075016.68557849 * Math.cos((origin.latitude * Math.PI) / 180);
  const oldMetersPerImagePixel = circumferenceAtLatitude / (256 * 2 ** 18);
  const newMetersPerImagePixel = circumferenceAtLatitude / (512 * 2 ** 17);
  assert.equal(newMetersPerImagePixel, oldMetersPerImagePixel);
  for (const devicePixelRatio of [1, 2, 3]) {
    const groundMetersPerDevicePixel =
      circumferenceAtLatitude / (512 * 2 ** current.initialZoom * devicePixelRatio);
    const imagePixelEnlargement = 0.6 / groundMetersPerDevicePixel;
    assert.ok(imagePixelEnlargement >= devicePixelRatio * 2);
    assert.equal(PUBLIC_ROOF_IMAGERY.resolutionMeters, undefined);
  }
  assert.equal(publicRasterView({ ...PUBLIC_ROOF_IMAGERY, maxNativeZoom: 20 }).maxCameraZoom, 19);
});

test('invalid imagery coordinates cause no public metadata request', async () => {
  const imagery = await publicRoofImagery(
    { latitude: Number.NaN, longitude: origin.longitude },
    {
      fetchImpl: async () => {
        assert.fail('Invalid coordinates must not reach the metadata service.');
      },
    },
  );
  assert.deepEqual(imagery, PUBLIC_ROOF_IMAGERY);
});
