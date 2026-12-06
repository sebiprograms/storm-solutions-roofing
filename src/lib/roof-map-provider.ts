export type RoofMapConfiguration =
  | { provider: 'maplibre'; measurementSwitchAllowed: false }
  | {
      provider: 'google';
      googleMapsApiKey: string;
      measurementSwitchAllowed: boolean;
    };

export function getRoofMapConfiguration(
  env: Readonly<Record<string, string | undefined>> = process.env,
): RoofMapConfiguration {
  const provider = env.ROOF_MAP_PROVIDER ?? 'auto';
  const key = env.GOOGLE_MAPS_BROWSER_API_KEY?.trim();
  if (!['auto', 'google'].includes(provider) || !key || !/^[A-Za-z0-9_-]{20,200}$/.test(key))
    return { provider: 'maplibre', measurementSwitchAllowed: false };
  return {
    provider: 'google',
    googleMapsApiKey: key,
    measurementSwitchAllowed: env.GOOGLE_MAPS_LINKED_EDITOR_LICENSE_CONFIRMED === 'true',
  };
}
