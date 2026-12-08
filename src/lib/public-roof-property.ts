import type { PropertyAddress, RoofProperty } from './estimator-contract';
import type { ValidatedAddress } from './address-search-contract';
import { geocodePropertyAddress } from './roof-estimate';
import { discoverPublicRoofCandidates, publicRoofImagery } from './public-roof-data';
import {
  rankAuthoritativeBuildings,
  resolveAuthoritativePropertyAddress,
} from './authoritative-property-match';
import { PROPERTY_MATCH_VERSION } from './property-match-policy';

export async function locatePublicRoofProperty(
  address: PropertyAddress,
  {
    env = process.env,
    fetchImpl = fetch,
    validatedAddress,
  }: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    validatedAddress?: ValidatedAddress;
  } = {},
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
    propertyMatch: {
      version: PROPERTY_MATCH_VERSION,
      status: 'unavailable',
      confidence: 'unavailable',
      reasons: ['Public records did not establish a reliable property and building match.'],
    },
    message:
      "We've received your information. A member of our roofing team can provide a more accurate estimate for your property through a free professional inspection.",
  };
  if (env.ROOF_PUBLIC_DATA_ENABLED === 'false') return unavailable;
  try {
    const evidence = await resolveAuthoritativePropertyAddress(address, {
      fetchImpl,
      validatedAddress,
    });
    const usesAuthoritativeCoordinates = !!evidence.coordinates;
    const coordinates = evidence.coordinates ?? (await geocodePropertyAddress(address, fetchImpl));
    if (!coordinates) return unavailable;
    const [discovered, imagery] = await Promise.all([
      discoverPublicRoofCandidates(coordinates, {
        fetchImpl,
        radiusMeters: usesAuthoritativeCoordinates ? evidence.searchRadiusMeters : 150,
        ...(evidence.status === 'matched' && evidence.parcel
          ? {
              acceptCandidates: (candidates: Parameters<typeof rankAuthoritativeBuildings>[1]) => {
                const match = rankAuthoritativeBuildings(evidence, candidates);
                if (match.status === 'matched') return true;
                return match.allowsSourceFallback ? false : 'stop';
              },
            }
          : {}),
      }),
      publicRoofImagery(coordinates, { fetchImpl }),
    ]);
    const match = rankAuthoritativeBuildings(evidence, discovered.candidates);
    const selected =
      match.status === 'matched' && match.confidence === 'high'
        ? discovered.candidates.find((candidate) => candidate.id === match.selectedCandidateId)
        : undefined;
    const ranking = selected
      ? match.rankings.find((candidate) => candidate.candidateId === selected.id)
      : undefined;
    const addressSource = evidence.addressPoint
      ? {
          label: 'Texas StratMap address points',
          url: evidence.addressPoint.sourceUrl,
        }
      : evidence.parcel
        ? {
            label: evidence.parcel.sourceLabel ?? 'Public appraisal district parcel address',
            url: evidence.parcel.sourceUrl,
          }
        : undefined;
    return {
      ...unavailable,
      status: 'selection_required',
      coordinates,
      candidates: discovered.candidates,
      imagery,
      confidence: 'medium',
      measurementMethod: 'confirmed-footprint-and-slope',
      ...(selected
        ? {
            footprintSqFt: selected.footprintSqFt,
            footprint: selected.footprint,
            structures: [
              {
                id: 'main-roof',
                name: 'Main Roof',
                candidateId: selected.id,
                footprint: selected.footprint,
                slope: 'medium' as const,
              },
            ],
          }
        : {}),
      source: selected
        ? 'Public building outline matched to address and parcel records'
        : 'Public building outlines and customer-confirmed roof edges',
      sourceUrl: selected?.sourceUrl ?? discovered.candidates[0]?.sourceUrl ?? imagery.sourceUrl,
      attribution: [
        ...evidence.attribution,
        ...(!usesAuthoritativeCoordinates
          ? [
              {
                label: 'U.S. Census Bureau address-range geocoding',
                url: 'https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html',
              },
            ]
          : []),
        ...discovered.attribution,
        { label: imagery.attribution, url: imagery.sourceUrl },
      ],
      assumptions: [
        ...evidence.assumptions,
        ...discovered.assumptions.filter(
          (assumption) =>
            !usesAuthoritativeCoordinates ||
            !assumption.startsWith('The address point may be interpolated'),
        ),
        ...(selected
          ? [
              'Address and parcel records identify the suggested building, not its measured roof surface. Confirm the highlighted building before continuing.',
              'Parcel area, lot size and living area are not used as roof area. Roof slope remains a customer-selected assumption.',
            ]
          : []),
        imagery.acquisitionDate
          ? `The USDA catalog lists imagery acquired on ${imagery.acquisitionDate} at the approximate address point. Surrounding tiles and fallback imagery may have different dates; later roof changes may not be visible. This date does not describe ArcGIS visual imagery.`
          : 'The public measurement image acquisition date is unavailable; check that the outline matches the current roof.',
      ],
      propertyMatch: {
        version: PROPERTY_MATCH_VERSION,
        status: selected ? 'matched' : match.status === 'matched' ? 'ambiguous' : match.status,
        confidence: selected ? 'high' : match.confidence === 'high' ? 'low' : match.confidence,
        ...(selected ? { selectedCandidateId: selected.id } : {}),
        ...(addressSource ? { addressSource } : {}),
        ...(evidence.addressPoint ? { addressPointId: evidence.addressPoint.id } : {}),
        ...(evidence.addressPoint?.acquisitionDate
          ? { addressAcquisitionDate: evidence.addressPoint.acquisitionDate }
          : {}),
        ...(evidence.parcel
          ? {
              parcelId: evidence.parcel.id,
              ...(evidence.parcel.postalCode && evidence.parcel.postalCode !== address.postalCode
                ? {
                    postalCodeDiscrepancy: {
                      submitted: address.postalCode,
                      recorded: evidence.parcel.postalCode,
                    },
                  }
                : {}),
              parcelSource: {
                label: evidence.parcel.sourceLabel ?? 'Public appraisal district parcels',
                url: evidence.parcel.sourceUrl,
              },
            }
          : {}),
        ...(ranking
          ? {
              parcelOverlapRatio: ranking.parcelOverlapRatio,
              addressPointInside: ranking.addressPointInside,
              ...(ranking.addressPointDistanceMeters === null
                ? {}
                : { addressPointDistanceMeters: ranking.addressPointDistanceMeters }),
            }
          : {}),
        reasons: match.reasons,
      },
      message: selected
        ? 'We found your property. Confirm the highlighted roof.'
        : discovered.message,
      requiresConfirmation: true,
    };
  } catch {
    return unavailable;
  }
}
