import type { StyleSpecification } from 'maplibre-gl';

export const ARCGIS_BASEMAP_STYLE = 'arcgis/imagery';
export const ARCGIS_PROPERTY_ZOOM = 18;
export const ARCGIS_MAX_ZOOM = 20;

export type ArcGISMapFailure = 'authorization' | 'load' | 'timeout';

/** MapLibre's 512px camera zoom differs from a 256px raster's XYZ zoom. */
export function arcgisImageryMaxZoom(style: StyleSpecification) {
  const rasterLimits = Object.values(style.sources)
    .filter((source) => source.type === 'raster')
    .map((source) =>
      source.maxzoom === undefined
        ? undefined
        : source.maxzoom - Math.log2(512 / (source.tileSize ?? 512)),
    )
    .filter((zoom): zoom is number => Number.isFinite(zoom));
  return rasterLimits.length
    ? Math.min(ARCGIS_MAX_ZOOM, Math.max(...rasterLimits))
    : ARCGIS_MAX_ZOOM;
}

export function arcgisMapFailure(error: unknown): ArcGISMapFailure {
  if (!error || typeof error !== 'object') return 'load';
  const status = 'status' in error ? Number(error.status) : NaN;
  const code = 'code' in error ? Number(error.code) : NaN;
  return [401, 403, 498, 499].includes(status) || [401, 403, 498, 499].includes(code)
    ? 'authorization'
    : 'load';
}
