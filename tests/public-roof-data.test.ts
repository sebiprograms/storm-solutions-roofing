import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  discoverPublicRoofCandidates,
  PUBLIC_ROOF_IMAGERY,
  publicRoofImagery,
} from '../src/lib/public-roof-data';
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

test('public aerial descriptor has attribution, a fixed USGS origin and no credential', () => {
  assert.equal(PUBLIC_ROOF_IMAGERY.id, 'usgs-conus-ortho');
  assert.equal(PUBLIC_ROOF_IMAGERY.acquisitionYear, null);
  assert.equal(PUBLIC_ROOF_IMAGERY.maxNativeZoom, 18);
  assert.match(PUBLIC_ROOF_IMAGERY.attribution, /USDA, USGS/);
  assert.match(PUBLIC_ROOF_IMAGERY.tiles[0], /bbox=\{bbox-epsg-3857\}/);
  const url = new URL(PUBLIC_ROOF_IMAGERY.tiles[0]);
  assert.equal(url.host, 'imagery.nationalmap.gov');
  assert.deepEqual(JSON.parse(url.searchParams.get('mosaicRule')!), { where: "agency = 'USDA'" });
  assert.equal(/token|api[_-]?key/i.test(PUBLIC_ROOF_IMAGERY.tiles[0]), false);
});

test('per-property imagery metadata locks the rendered image to its actual USDA source', async () => {
  const imagery = await publicRoofImagery(origin, {
    fetchImpl: async (input, init) => {
      assert.equal(String(input), PUBLIC_ROOF_IMAGERY.sourceUrl + '/query');
      assert.equal(init?.method, 'POST');
      assert.equal(init?.redirect, 'error');
      assert.equal(init?.cache, 'no-store');
      const form = new URLSearchParams(String(init?.body));
      assert.equal(form.get('where'), "Category = 1 AND agency = 'USDA'");
      assert.equal(form.get('resultRecordCount'), '1');
      assert.equal(form.get('orderByFields'), 'Year DESC,acquisition_date DESC,OBJECTID DESC');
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
  assert.equal(imagery.id, 'usda-naip-99');
  assert.equal(imagery.acquisitionYear, 2022);
  assert.equal(imagery.acquisitionDate, '2022-09-13');
  assert.equal(imagery.resolutionMeters, 0.6);
  assert.equal(imagery.maxNativeZoom, 18);
  assert.match(imagery.tiles[0], /\{bbox-epsg-3857\}/);
  assert.deepEqual(JSON.parse(new URL(imagery.tiles[0]).searchParams.get('mosaicRule')!), {
    where: "agency = 'USDA'",
    mosaicMethod: 'esriMosaicLockRaster',
    lockRasterIds: [99],
  });
});

test('missing, non-USDA and failed catalog metadata retain the unknown-date permitted source', async () => {
  for (const response of [
    () => json([]),
    () => json([{ attributes: { OBJECTID: 1, Year: 2022, agency: 'commercial-provider' } }]),
    () => new Response('private provider diagnostic', { status: 500 }),
  ]) {
    const imagery = await publicRoofImagery(origin, { fetchImpl: async () => response() });
    assert.deepEqual(imagery, PUBLIC_ROOF_IMAGERY);
    assert.notEqual(imagery.tiles, PUBLIC_ROOF_IMAGERY.tiles);
    assert.equal(imagery.acquisitionYear, null);
  }
});

test('ambiguous resolution units and conflicting dates are not converted or invented', async () => {
  const imagery = await publicRoofImagery(origin, {
    fetchImpl: async () =>
      json([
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
