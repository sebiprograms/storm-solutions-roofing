export type RoofMapConfiguration =
  | { provider: 'maplibre'; measurementSwitchAllowed: false }
  | {
      provider: 'arcgis';
      arcgisApiKey: string;
      measurementSwitchAllowed: true;
    };

export function getRoofMapConfiguration(
  env: Readonly<Record<string, string | undefined>> = process.env,
): RoofMapConfiguration {
  const provider = env.ROOF_MAP_PROVIDER ?? 'auto';
  const key = env.ARCGIS_BROWSER_API_KEY?.trim();
  // ArcGIS credentials include both AAPK tokens and signed, dot-separated tokens.
  if (!['auto', 'arcgis'].includes(provider) || !key || !/^[A-Za-z0-9_.-]{20,8192}$/.test(key))
    return { provider: 'maplibre', measurementSwitchAllowed: false };
  return {
    provider: 'arcgis',
    arcgisApiKey: key,
    measurementSwitchAllowed: true,
  };
}
