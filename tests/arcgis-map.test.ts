import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StyleSpecification } from 'maplibre-gl';
import {
  arcgisIdentificationStyle,
  arcgisImageryMaxZoom,
  arcgisMapFailure,
} from '../src/lib/arcgis-map';

test('ArcGIS native tile limits convert to MapLibre camera zoom without enlarging capped rasters', () => {
  const style = (tileSize: number, maxzoom: number): StyleSpecification => ({
    version: 8,
    sources: { imagery: { type: 'raster', tiles: [], tileSize, maxzoom } },
    layers: [],
  });
  assert.equal(arcgisImageryMaxZoom(style(256, 19)), 18);
  assert.equal(arcgisImageryMaxZoom(style(512, 19)), 19);
  assert.equal(arcgisImageryMaxZoom(style(256, 23)), 18);
  assert.equal(arcgisImageryMaxZoom({ version: 8, sources: {}, layers: [] }), 19);
});

test('the identification style limits raster requests to verified local coverage and retains source attribution', () => {
  const original: StyleSpecification = {
    version: 8,
    sources: {
      imagery: {
        type: 'raster',
        tiles: ['https://example.invalid/{z}/{x}/{y}'],
        tileSize: 256,
        maxzoom: 23,
        attribution: 'Original imagery provider',
      },
      labels: {
        type: 'vector',
        tiles: ['https://example.invalid/labels/{z}/{x}/{y}'],
        maxzoom: 23,
      },
    },
    layers: [{ id: 'imagery', type: 'raster', source: 'imagery' }],
  };
  const limited = arcgisIdentificationStyle(original);
  const imagery = limited.sources.imagery;
  const labels = limited.sources.labels;
  const originalImagery = original.sources.imagery;
  assert.ok(imagery.type === 'raster');
  assert.ok(labels.type === 'vector');
  assert.ok(originalImagery.type === 'raster');
  assert.equal(imagery.maxzoom, 19);
  assert.equal(labels.maxzoom, 23);
  assert.equal(originalImagery.maxzoom, 23);
  assert.deepEqual(limited.layers, original.layers);
  assert.equal(imagery.attribution, 'Original imagery provider');
  assert.equal(arcgisImageryMaxZoom(limited), 18);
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
