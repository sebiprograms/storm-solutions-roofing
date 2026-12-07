import polygonClipping, { type Polygon } from 'polygon-clipping';
import { retainBoundLidarResearch } from './lidar-research';
import {
  estimateSelectionSchema,
  roofSlopes,
  type EstimateSelection,
  type PropertyCoordinates,
  type RoofEstimate,
  type RoofProperty,
} from './estimator-contract';
import {
  approvedRoofPricing,
  calculateRoofSurfaceArea,
  distanceMeters,
  flatRoofReviewReason,
  footprintAreaSqFt,
  roofMaterialPricing,
  type RoofEnvironment,
} from './roof-estimate';

export class InvalidRoofOutline extends Error {}

function ringArea(ring: number[][]): number {
  if (ring.length < 4) return 0;
  const radians = Math.PI / 180;
  const latitude = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
  const origin = ring[0];
  const project = (point: number[]) => [
    (point[0] - origin[0]) * radians * 6_371_008.8 * Math.cos(latitude * radians),
    (point[1] - origin[1]) * radians * 6_371_008.8,
  ];
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = project(ring[i]);
    const b = project(ring[i + 1]);
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum / 2) * 10.76391041671;
}

function asPolygon(footprint: PropertyCoordinates[]): Polygon {
  return [footprint.map((point) => [point.longitude, point.latitude])];
}

function intersects(a: PropertyCoordinates[], b: PropertyCoordinates[]) {
  const overlap = polygonClipping.intersection(asPolygon(a), asPolygon(b));
  return overlap.some((polygon) => {
    const area =
      ringArea(polygon[0]) - polygon.slice(1).reduce((sum, hole) => sum + ringArea(hole), 0);
    return area > 0.5;
  });
}

/** Validate customer-confirmed geometry and calculate an assumption-based replacement range. */
export function estimateConfirmedRoof(
  saved: RoofProperty,
  input: EstimateSelection,
  env: RoofEnvironment = process.env,
): { property: RoofProperty; estimate: RoofEstimate } {
  const parsed = estimateSelectionSchema.safeParse(input);
  if (
    !parsed.success ||
    !saved.coordinates ||
    !['selection_required', 'located'].includes(saved.status)
  )
    throw new InvalidRoofOutline('Please confirm the roof outline on the map.');
  const selection = parsed.data;
  const structures = selection.structures ?? saved.structures;
  if (!structures?.length || structures.length > 6)
    throw new InvalidRoofOutline('Select your main roof or draw its outline.');
  if (new Set(structures.map((structure) => structure.id)).size !== structures.length)
    throw new InvalidRoofOutline('Each roof should be included only once.');
  if (structures.reduce((sum, structure) => sum + structure.footprint.length, 0) > 1500)
    throw new InvalidRoofOutline('Please simplify the roof outlines before continuing.');

  const measured = structures.map((structure) => {
    const footprintSqFt = footprintAreaSqFt(structure.footprint);
    if (
      !footprintSqFt ||
      structure.footprint.some((point) => distanceMeters(point, saved.coordinates!) > 750)
    )
      throw new InvalidRoofOutline(
        'Keep a complete, non-crossing roof outline near the property address.',
      );
    if (
      structure.candidateId &&
      !saved.candidates?.some((candidate) => candidate.id === structure.candidateId)
    )
      throw new InvalidRoofOutline('Choose a roof shown for this property, or draw a new outline.');
    const pitchRise = roofSlopes.find((slope) => slope.value === structure.slope)!.rise;
    const roofAreaSqFt = calculateRoofSurfaceArea(footprintSqFt, pitchRise);
    if (!roofAreaSqFt) throw new InvalidRoofOutline('Please check the roof outline and slope.');
    return {
      id: structure.id,
      name: structure.name,
      footprintSqFt,
      roofAreaSqFt,
      pitchRise,
      slope: structure.slope,
    };
  });
  try {
    for (let i = 0; i < structures.length; i++) {
      for (let j = i + 1; j < structures.length; j++) {
        if (intersects(structures[i].footprint, structures[j].footprint))
          throw new InvalidRoofOutline(
            'Roof outlines overlap. Remove the duplicate area before continuing.',
          );
      }
    }
  } catch (error) {
    if (error instanceof InvalidRoofOutline) throw error;
    throw new InvalidRoofOutline(
      'We could not validate these outlines. Please adjust them or request an inspection.',
    );
  }

  const footprintSqFt =
    Math.round(measured.reduce((sum, roof) => sum + roof.footprintSqFt, 0) * 10) / 10;
  const roofAreaSqFt =
    Math.round(measured.reduce((sum, roof) => sum + roof.roofAreaSqFt, 0) * 10) / 10;
  if (footprintSqFt > 200_000 || roofAreaSqFt > 600_000)
    throw new InvalidRoofOutline(
      'This property needs a professional measurement before we can price it.',
    );
  const assumptions = [
    ...saved.assumptions.filter((assumption) => !assumption.startsWith('Selected slope:')),
    ...measured.map(
      (roof) =>
        `Selected slope: ${roof.name} uses the representative ${roof.pitchRise}/12 ${roof.slope} assumption; this is not a measured roof pitch.`,
    ),
    'The customer confirmed the roof edges on the aerial map. No additional overhang allowance is added.',
    'Surface area is calculated separately for each selected structure. Complex roof planes are not reconstructed.',
    'This is an assumption-based estimate; measurement error has not been calibrated against verified roof reports.',
  ];
  const suggestedCandidate = saved.propertyMatch?.selectedCandidateId
    ? saved.candidates?.find(
        (candidate) => candidate.id === saved.propertyMatch!.selectedCandidateId,
      )
    : undefined;
  const keepsSuggestedBuilding =
    structures.length === 1 &&
    suggestedCandidate &&
    structures[0].candidateId === suggestedCandidate.id &&
    structures[0].footprint.length === suggestedCandidate.footprint.length &&
    structures[0].footprint.every(
      (point, index) =>
        point.latitude === suggestedCandidate.footprint[index].latitude &&
        point.longitude === suggestedCandidate.footprint[index].longitude,
    );
  const property: RoofProperty = {
    ...retainBoundLidarResearch(saved, structures),
    ...(saved.propertyMatch?.status === 'matched' && !keepsSuggestedBuilding
      ? {
          propertyMatch: {
            ...saved.propertyMatch,
            status: 'ambiguous' as const,
            confidence: 'low' as const,
            selectedCandidateId: undefined,
            parcelOverlapRatio: undefined,
            addressPointInside: undefined,
            addressPointDistanceMeters: undefined,
            reasons: [
              ...saved.propertyMatch.reasons,
              'The customer changed the suggested roof selection. The original automatic match does not verify the revised outlines.',
            ],
          },
        }
      : {}),
    status: 'located',
    footprint: structures[0].footprint,
    footprintSqFt,
    roofAreaSqFt,
    pitchRise: measured[0].pitchRise,
    structures,
    confidence: 'medium',
    confirmedOutline: true,
    measurementMethod: 'confirmed-footprint-and-slope',
    assumptions,
    requiresConfirmation: false,
    message: 'Your roof outline and slope selection are saved.',
  };
  const pricing = approvedRoofPricing(env);
  const materialPricing = roofMaterialPricing(selection.material, env);
  const rate = materialPricing?.rate;
  const base: RoofEstimate = {
    status: 'manual_assessment',
    material: selection.material,
    footprintSqFt,
    roofAreaSqFt,
    pitchRise: measured[0].pitchRise,
    wastePercent: rate?.wastePercent ?? 0,
    priceLow: null,
    priceHigh: null,
    currency: 'USD',
    confidence: 'medium',
    assumptions,
    pricingVersion: pricing?.version ?? null,
    structures: measured,
    measurementMethod: 'Roof outline with selected slope',
    message:
      'Your roof information is saved. Our team can provide a free inspection and confirm the price.',
  };
  const flatReview = flatRoofReviewReason({
    material: selection.material,
    footprints: structures.map((structure) => structure.footprint),
    pitchRises: measured.map((roof) => roof.pitchRise),
    footprintSqFt,
    confidence: saved.confidence,
    maxAreaSqFt: materialPricing?.maxAreaSqFt ?? 10_000,
  });
  if (flatReview) {
    return {
      property,
      estimate: {
        ...base,
        message: flatReview,
      },
    };
  }
  if (!rate) return { property, estimate: base };
  const pricingArea = roofAreaSqFt * (1 + rate.wastePercent / 100);
  const low = Math.floor((pricingArea * rate.lowPerSqFt) / 100) * 100;
  const high = Math.ceil((pricingArea * rate.highPerSqFt) / 100) * 100;
  if (!Number.isFinite(low) || !Number.isFinite(high) || low < 100 || high < low)
    return { property, estimate: base };
  return {
    property,
    estimate: {
      ...base,
      status: 'completed',
      ...(selection.material === 'flat-roofing'
        ? {
            pricingApproval: materialPricing!.provisional
              ? ('provisional' as const)
              : ('approved' as const),
          }
        : {}),
      priceLow: low,
      priceHigh: high,
      assumptions: [
        ...assumptions,
        ...(materialPricing?.provisional
          ? [
              'Flat roofing uses provisional preview rates that have not been approved by the contractor for production.',
            ]
          : []),
        ...(selection.material === 'flat-roofing'
          ? [
              'The flat-roof installed rate includes labor and material allowance; no separate labor charge or extra waste percentage is added. Roof slope multiplier: 1.0.',
            ]
          : []),
        rate.wastePercent === 0
          ? 'The installed rate includes the material allowance; no extra waste percentage is added.'
          : `An additional ${rate.wastePercent}% material allowance is included in the pricing basis.`,
        'Final measurements, roofing system, scope and price require an on-site professional inspection.',
      ],
      message:
        'Your preliminary roof replacement estimate is ready. An inspection confirms the final price.',
    },
  };
}
