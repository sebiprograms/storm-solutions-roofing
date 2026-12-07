import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StyleSpecification } from 'maplibre-gl';
import { arcgisImageryMaxZoom, arcgisMapFailure } from '../src/lib/arcgis-map';

test('ArcGIS native tile limits convert to MapLibre camera zoom without enlarging capped rasters', () => {
  const style = (tileSize: number, maxzoom: number): StyleSpecification => ({
    version: 8,
    sources: { imagery: { type: 'raster', tiles: [], tileSize, maxzoom } },
    layers: [],
  });
  assert.equal(arcgisImageryMaxZoom(style(256, 19)), 18);
  assert.equal(arcgisImageryMaxZoom(style(512, 19)), 19);
  assert.equal(arcgisImageryMaxZoom(style(256, 23)), 20);
  assert.equal(arcgisImageryMaxZoom({ version: 8, sources: {}, layers: [] }), 20);
});

test('ArcGIS authorization failures include expired tokens without exposing service error content', () => {
  for (const code of [401, 403, 498, 499]) {
    assert.equal(arcgisMapFailure({ code, message: 'private service details' }), 'authorization');
    assert.equal(arcgisMapFailure({ status: code }), 'authorization');
  }
  for (const error of [undefined, null, new Error('network'), { status: 429 }, { code: 500 }]) {
    assert.equal(arcgisMapFailure(error), 'load');
  }
});
