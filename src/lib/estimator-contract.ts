import { z } from 'zod';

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
export type RoofMaterial = 'asphalt-shingles' | 'standing-seam-metal';
export type MeasurementConfidence = 'high' | 'medium' | 'low' | 'unavailable';
export type PropertyCoordinates = { latitude: number; longitude: number };
export type DataAttribution = { label: string; url: string };

export const roofMaterials: { value: RoofMaterial; label: string }[] = [
  { value: 'asphalt-shingles', label: 'Asphalt shingles' },
  { value: 'standing-seam-metal', label: 'Standing-seam metal' },
];

export type RoofProperty = {
  status: 'located' | 'manual_assessment';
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
  message: string;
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
    material: z.enum(['asphalt-shingles', 'standing-seam-metal']),
    pitchRise: z.number().finite().min(0).max(18).optional(),
    footprintConfirmed: z.literal(true, {
      error: 'Confirm that the building outline matches your property.',
    }),
  })
  .strict();
export type EstimateSelection = z.infer<typeof estimateSelectionSchema>;

export function formatPropertyAddress(address: PropertyAddress): string {
  return `${address.line1}, ${address.city}, ${address.state} ${address.postalCode}`;
}
