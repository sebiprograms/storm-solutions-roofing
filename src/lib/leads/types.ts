import type {
  EstimateSelection,
  EstimatorSnapshot,
  PropertyAddress,
  RoofEstimate,
  RoofProperty,
} from '../estimator-contract';
import type { ValidatedAddress } from '../address-search-contract';

export type LeadStatus =
  | 'new_lead'
  | 'estimator_started'
  | 'property_located'
  | 'estimate_completed'
  | 'estimator_abandoned'
  | 'contacted'
  | 'inspection_scheduled'
  | 'quote_provided'
  | 'won'
  | 'lost';

export type LeadAttribution = Partial<
  Record<
    | 'sourcePath'
    | 'referrerHost'
    | 'utmSource'
    | 'utmMedium'
    | 'utmCampaign'
    | 'utmTerm'
    | 'utmContent'
    | 'gclid'
    | 'gbraid'
    | 'wbraid'
    | 'msclkid'
    | 'fbclid',
    string
  >
>;

export type LeadInput = {
  name: string;
  email: string;
  phone: string;
  address: string | PropertyAddress;
  service: string;
  source: string;
  notes?: string;
  consent: true;
  requestId?: string;
  attribution?: LeadAttribution;
};

export type LeadRecord = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  addressParts: PropertyAddress | null;
  validatedAddress?: ValidatedAddress;
  service: string;
  source: string;
  notes: string;
  status: LeadStatus;
  submittedAt: string;
  updatedAt: string;
  consent: true;
  consentAt: string;
  attribution: LeadAttribution;
  estimatorStatus: 'not_started' | 'in_progress' | 'manual_assessment' | 'completed' | 'abandoned';
  property: RoofProperty | null;
  estimate: RoofEstimate | null;
  completedAt: string | null;
  crmSyncStatus: string;
  notificationStatus: string;
};

export type LeadEnvironment = {
  NODE_ENV?: string;
  VERCEL?: string;
  SITE_URL?: string;
  DATABASE_URL?: string;
  DATABASE_SSL_CA?: string;
  LEAD_STORAGE_MODE?: string;
  LEAD_LOCAL_DB_PATH?: string;
  LEAD_WEBHOOK_URL?: string;
  LEAD_WEBHOOK_TOKEN?: string;
  LEAD_NOTIFICATION_WEBHOOK_URL?: string;
  LEAD_NOTIFICATION_WEBHOOK_TOKEN?: string;
  LEAD_JOBS_TOKEN?: string;
  CRON_SECRET?: string;
  ROOF_ESTIMATE_PRICING_JSON?: string;
  ROOF_FOOTPRINT_OVERPASS_URL?: string;
  ROOF_PUBLIC_DATA_ENABLED?: string;
  ROOF_MAP_PROVIDER?: string;
  ARCGIS_BROWSER_API_KEY?: string;
  [key: string]: string | undefined;
};

export type LeadReceipt = {
  leadId: string;
  created: boolean;
  submittedAt: string;
  localOnly: boolean;
};

export type EstimatorStart = LeadInput & {
  address: PropertyAddress;
  requestId: string;
  addressSelectionId?: string;
};

export type EstimatorSession = {
  token: string;
  estimation: EstimatorSnapshot;
};

export type LeadServiceDependencies = {
  env: LeadEnvironment;
  now?: () => number;
  fetchImpl?: typeof fetch;
  locateProperty?: (
    address: PropertyAddress,
    validatedAddress?: ValidatedAddress,
  ) => Promise<RoofProperty>;
  calculateEstimate?: (property: RoofProperty, selection: EstimateSelection) => RoofEstimate;
};
