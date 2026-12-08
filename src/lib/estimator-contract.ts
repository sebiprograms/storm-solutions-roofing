import { z } from 'zod';
import type { LidarResearchResult } from './lidar-contract';

const states = [
  'AL',
  'AK',
  'AZ',
  'AR',
  'CA',
  'CO',
  'CT',
  'DE',
  'DC',
  'FL',
  'GA',
  'HI',
  'ID',
  'IL',
  'IN',
  'IA',
  'KS',
  'KY',
  'LA',
  'ME',
  'MD',
  'MA',
  'MI',
  'MN',
  'MS',
  'MO',
  'MT',
  'NE',
  'NV',
  'NH',
  'NJ',
  'NM',
  'NY',
  'NC',
  'ND',
  'OH',
  'OK',
  'OR',
  'PA',
  'RI',
  'SC',
  'SD',
  'TN',
  'TX',
  'UT',
  'VT',
  'VA',
  'WA',
  'WV',
  'WI',
  'WY',
] as const;

export const propertyAddressSchema = z
  .object({
    line1: z
      .string()
      .trim()
      .min(5, 'Enter the street address.')
      .max(200, 'Use 200 characters or fewer.')
      .refine(
        (value) => /^\d+[A-Za-z]?(?:[-/]\d+)?\s+\S/.test(value),
        'Enter the building number and street name.',
      ),
    city: z.string().trim().min(2, 'Enter the city.').max(100, 'Use 100 characters or fewer.'),
    state: z
      .string()
      .trim()
      .toUpperCase()
      .pipe(z.enum(states, { error: 'Choose a valid state.' })),
    postalCode: z
      .string()
      .trim()
      .regex(/^\d{5}(?:-\d{4})?$/, 'Enter a valid ZIP code.'),
  })
  .strict();

export type PropertyAddress = z.infer<typeof propertyAddressSchema>;
export type RoofMaterial = 'asphalt-shingles' | 'standing-seam-metal' | 'flat-roofing';
export type MeasurementConfidence = 'high' | 'medium' | 'low' | 'unavailable';
export type PropertyCoordinates = { latitude: number; longitude: number };
export type DataAttribution = { label: string; url: string };
export type RoofPropertyMatch = {
  version?: string;
  status: 'matched' | 'ambiguous' | 'unavailable';
  confidence: MeasurementConfidence;
  selectedCandidateId?: string;
  addressSource?: DataAttribution;
  addressPointId?: string;
  addressAcquisitionDate?: string;
  parcelId?: string;
  parcelSource?: DataAttribution;
  postalCodeDiscrepancy?: { submitted: string; recorded: string };
  reasons: string[];
  parcelOverlapRatio?: number;
  addressPointInside?: boolean;
  addressPointDistanceMeters?: number;
};
export type RoofBuildingCandidate = {
  id: string;
  coordinates: PropertyCoordinates;
  footprint: PropertyCoordinates[];
  footprintSqFt: number;
  sourceId?: string;
  sourceLabel?: string;
  sourceUrl?: string;
  sourceYear?: number | null;
  outlineKind?: 'roofprint' | 'building-footprint' | 'unknown';
  residentialUse?: 'single-family' | 'other' | 'unavailable';
};
export type RoofSlope = 'flat' | 'shallow' | 'medium' | 'steep';
export const roofSlopes: { value: RoofSlope; label: string; rise: number }[] = [
  { value: 'flat', label: 'Flat', rise: 0 },
  { value: 'shallow', label: 'Shallow', rise: 4 },
  { value: 'medium', label: 'Medium', rise: 7 },
  { value: 'steep', label: 'Steep', rise: 10 },
];
export type RoofImagery = {
  id: string;
  label: string;
  tiles: string[];
  attribution: string;
  sourceUrl: string;
  acquisitionYear?: number | null;
  acquisitionDate?: string;
  acquisitionScope?: 'address-point';
  resolutionMeters?: number;
  maxNativeZoom?: number;
  tileSize?: 256 | 512;
  fallback?: RoofImagery;
};
export type RoofStructure = {
  id: string;
  name: string;
  footprint: PropertyCoordinates[];
  slope: RoofSlope;
  candidateId?: string;
};

export const roofMaterials: { value: RoofMaterial; label: string }[] = [
  { value: 'asphalt-shingles', label: 'Asphalt shingles' },
  { value: 'standing-seam-metal', label: 'Standing-seam metal' },
  { value: 'flat-roofing', label: 'Flat roofing' },
];

export type RoofProperty = {
  status: 'located' | 'manual_assessment' | 'selection_required';
  coordinates: PropertyCoordinates | null;
  footprintSqFt: number | null;
  footprint: PropertyCoordinates[] | null;
  roofAreaSqFt: number | null;
  pitchRise: number | null;
  confidence: MeasurementConfidence;
  source: string;
  sourceUrl: string | null;
  attribution: DataAttribution[];
  assumptions: string[];
  message: string;
  requiresConfirmation: boolean;
  candidates?: RoofBuildingCandidate[];
  imagery?: RoofImagery;
  structures?: RoofStructure[];
  measurementMethod?: 'confirmed-footprint-and-slope' | 'licensed-roof-measurement';
  confirmedOutline?: boolean;
  propertyMatch?: RoofPropertyMatch;
  /** Internal, server-produced research only; omitted from public estimator snapshots. */
  lidarResearch?: LidarResearchResult;
};

export type RoofEstimate = {
  status: 'completed' | 'manual_assessment';
  material: RoofMaterial;
  footprintSqFt: number;
  roofAreaSqFt: number | null;
  pitchRise: number | null;
  wastePercent: number;
  priceLow: number | null;
  priceHigh: number | null;
  currency: 'USD';
  confidence: MeasurementConfidence;
  assumptions: string[];
  pricingVersion: string | null;
  pricingApproval?: 'approved' | 'provisional';
  message: string;
  structures?: {
    id: string;
    name: string;
    footprintSqFt: number;
    roofAreaSqFt: number;
    pitchRise: number;
    slope: RoofSlope;
  }[];
  measurementMethod?: string;
};

export type EstimatorSnapshot = {
  leadId: string;
  expiresAt: string;
  address: string;
  stage: 'lead_saved' | 'property_located' | 'manual_assessment' | 'completed';
  property: RoofProperty | null;
  estimate: RoofEstimate | null;
};

export const estimateSelectionSchema = z
  .object({
    material: z.enum(['asphalt-shingles', 'standing-seam-metal', 'flat-roofing']),
    pitchRise: z.number().finite().min(0).max(18).optional(),
    footprintConfirmed: z.literal(true, {
      error: 'Confirm that the building outline matches your property.',
    }),
    slope: z.enum(['flat', 'shallow', 'medium', 'steep']).optional(),
    structures: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(120),
            name: z.string().trim().min(1).max(60),
            footprint: z
              .array(
                z
                  .object({
                    latitude: z.number().finite().min(-85).max(85),
                    longitude: z.number().finite().min(-180).max(180),
                  })
                  .strict(),
              )
              .min(4)
              .max(500),
            slope: z.enum(['flat', 'shallow', 'medium', 'steep']),
            candidateId: z.string().trim().min(1).max(120).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(6)
      .optional(),
  })
  .strict();
export type EstimateSelection = z.infer<typeof estimateSelectionSchema>;

export function formatPropertyAddress(address: PropertyAddress): string {
  return `${address.line1}, ${address.city}, ${address.state} ${address.postalCode}`;
}
