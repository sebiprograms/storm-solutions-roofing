import type { StyleSpecification } from 'maplibre-gl';

export const ARCGIS_BASEMAP_STYLE = 'arcgis/imagery';
export const ARCGIS_PROPERTY_ZOOM = 18;
export const ARCGIS_MAX_ZOOM = 19;
const VERIFIED_SOURCE_MAX_ZOOM = 19;

export type ArcGISMapFailure = 'authorization' | 'load' | 'timeout';

/** Houston QA found real tiles through XYZ19; advertised XYZ20/21 returned no data. */
export function arcgisIdentificationStyle(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    sources: Object.fromEntries(
      Object.entries(style.sources).map(([id, source]) => [
        id,
        source.type === 'raster'
          ? {
              ...source,
              maxzoom: Math.min(
                source.maxzoom ?? VERIFIED_SOURCE_MAX_ZOOM,
                VERIFIED_SOURCE_MAX_ZOOM,
              ),
            }
          : source,
      ]),
    ),
  };
}

/** MapLibre's 512px camera zoom differs from a 256px raster's XYZ zoom. */
export function arcgisImageryMaxZoom(style: StyleSpecification) {
  const rasterLimits = Object.values(style.sources)
    .filter((source) => source.type === 'raster')
    .map(
      (source) =>
        Math.min(source.maxzoom ?? VERIFIED_SOURCE_MAX_ZOOM, VERIFIED_SOURCE_MAX_ZOOM) -
        Math.log2(512 / (source.tileSize ?? 512)),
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
