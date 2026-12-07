import type { PropertyAddress, RoofProperty } from './estimator-contract';
import { geocodePropertyAddress } from './roof-estimate';
import { discoverPublicRoofCandidates, publicRoofImagery } from './public-roof-data';

export async function locatePublicRoofProperty(
  address: PropertyAddress,
  {
    env = process.env,
    fetchImpl = fetch,
  }: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch } = {},
): Promise<RoofProperty> {
  const unavailable: RoofProperty = {
    status: 'manual_assessment',
    coordinates: null,
    footprintSqFt: null,
    footprint: null,
    roofAreaSqFt: null,
    pitchRise: null,
    confidence: 'unavailable',
    source: 'Public roof data',
    sourceUrl: null,
    attribution: [],
    assumptions: [],
    requiresConfirmation: false,
    message:
      "We've received your information. A member of our roofing team can provide a more accurate estimate for your property through a free professional inspection.",
  };
  if (env.ROOF_PUBLIC_DATA_ENABLED === 'false') return unavailable;
  try {
    const coordinates = await geocodePropertyAddress(address, fetchImpl);
    if (!coordinates) return unavailable;
    const [discovered, imagery] = await Promise.all([
      discoverPublicRoofCandidates(coordinates, { fetchImpl }),
      publicRoofImagery(coordinates, { fetchImpl }),
    ]);
    return {
      ...unavailable,
      status: 'selection_required',
      coordinates,
      candidates: discovered.candidates,
      imagery,
      confidence: 'medium',
      measurementMethod: 'confirmed-footprint-and-slope',
      source: 'Public building outlines and customer-confirmed roof edges',
      sourceUrl: discovered.candidates[0]?.sourceUrl ?? imagery.sourceUrl,
      attribution: [
        {
          label: 'U.S. Census Bureau address-range geocoding',
          url: 'https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html',
        },
        ...discovered.attribution,
        { label: imagery.attribution, url: imagery.sourceUrl },
      ],
      assumptions: [
        ...discovered.assumptions,
        imagery.acquisitionDate
          ? `The USDA catalog lists imagery acquired on ${imagery.acquisitionDate} at the approximate address point. Surrounding tiles and fallback imagery may have different dates; later roof changes may not be visible. This date does not describe ArcGIS visual imagery.`
          : 'The public measurement image acquisition date is unavailable; check that the outline matches the current roof.',
      ],
      message: discovered.message,
      requiresConfirmation: true,
    };
  } catch {
    return unavailable;
  }
}
