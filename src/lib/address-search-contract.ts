import type { PropertyCoordinates } from './estimator-contract';

export type AddressSuggestion = {
  id: string;
  label: string;
  line1: string;
  city: string;
  state: 'TX';
  postalCode: string;
  county: string;
};

export type AddressSearchResponse = {
  ok: boolean;
  enabled: boolean;
  available: boolean;
  suggestions: AddressSuggestion[];
  message?: string;
};

export type ValidatedAddress = AddressSuggestion & {
  coordinates: PropertyCoordinates;
  source: {
    collectionId: string;
    releaseYear: number;
    countyFips: number;
    archiveSha256: string;
    sourceOrdinal: number;
    dateAcquired: string;
    dateUpdatedRaw: string;
    sourceName: string;
    sourceUrl: string;
  };
  conflictingLocations: boolean;
};
