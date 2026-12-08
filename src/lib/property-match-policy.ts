import type { EstimatorSnapshot, RoofProperty } from './estimator-contract';

export const PROPERTY_MATCH_VERSION = '2026-12-08-address-parcel-v2';

/** Old public quotes can be rechecked only after an explicit customer action. */
export function isLegacyPublicProperty(property: RoofProperty | null | undefined) {
  return Boolean(
    property &&
      !property.propertyMatch &&
      property.measurementMethod !== 'licensed-roof-measurement' &&
      (property.measurementMethod === 'confirmed-footprint-and-slope' ||
        property.status === 'selection_required'),
  );
}

/** A failed lookup may be retried without replacing any confirmed measurement or quote. */
export function canRetryFailedPropertyMatch(
  property: RoofProperty | null | undefined,
  hasEstimate: boolean,
  completed: boolean,
) {
  if (
    !property ||
    hasEstimate ||
    completed ||
    property.confirmedOutline ||
    property.measurementMethod === 'licensed-roof-measurement' ||
    property.propertyMatch?.status === 'matched'
  )
    return false;
  return (
    property.status === 'manual_assessment' ||
    (property.status === 'selection_required' && !property.structures?.length)
  );
}

/** A new matcher release refreshes unsuccessful saved public lookups once on resume. */
export function shouldRefreshPropertyMatch(snapshot: EstimatorSnapshot) {
  const property = snapshot.property;
  return Boolean(
    property &&
      // Generic/manual providers do not participate in public matcher upgrades.
      (property.propertyMatch || property.measurementMethod === 'confirmed-footprint-and-slope') &&
      property.propertyMatch?.version !== PROPERTY_MATCH_VERSION &&
      canRetryFailedPropertyMatch(
        property,
        Boolean(snapshot.estimate),
        snapshot.stage === 'completed',
      ) &&
      (snapshot.stage !== 'manual_assessment' || property.status === 'manual_assessment'),
  );
}
