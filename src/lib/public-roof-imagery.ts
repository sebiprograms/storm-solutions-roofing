import type { RoofImagery } from './estimator-contract';

/** Source XYZ zoom; MapLibre's camera uses a separate 512px world convention. */
export function publicRasterNativeZoom(latitude: number, resolutionMeters: number, tileSize = 512) {
  return Math.max(
    12,
    Math.min(
      20,
      Math.ceil(
        Math.log2(
          (40075016.68557849 * Math.cos((latitude * Math.PI) / 180)) /
            (tileSize * resolutionMeters),
        ),
      ),
    ),
  );
}

export function publicRasterView(imagery: RoofImagery) {
  // Saved sessions without this field used 256px exports.
  const tileSize = imagery.tileSize === 512 ? 512 : 256;
  const maxNativeZoom = imagery.maxNativeZoom ?? (tileSize === 512 ? 17 : 18);
  const nativeCameraZoom = maxNativeZoom - Math.log2(512 / tileSize);
  // A little enlargement helps tapping; it does not add ground detail. DPR
  // changes display pixels, never the source GSD or any measurement geometry.
  const maxCameraZoom = Math.min(19, Math.max(16, nativeCameraZoom + 1.5));
  return { tileSize, maxNativeZoom, maxCameraZoom, initialZoom: Math.min(18, maxCameraZoom) };
}
