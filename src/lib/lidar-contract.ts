/** Internal research metadata. Never supplied by the browser or used to price a roof. */
export type LidarBinding = {
  propertyId: string;
  candidateId: string;
  parcelId: string;
  footprintSha256: string;
};

export type LidarResearchArtifact = {
  schemaVersion: 1;
  algorithmVersion: 'ssr-lidar-planes-1';
  researchOnly: true;
  status: 'research_measurement' | 'insufficient_data';
  binding: LidarBinding;
  source: {
    project: string;
    acquisitionStart: string;
    acquisitionEnd: string;
    url: string;
    horizontalCrs: string;
    verticalDatum: string;
    zUnits: string;
  };
  diagnostics: Record<string, unknown>;
  planes: {
    id: string;
    projectedAreaSqFt: number;
    surfaceAreaSqFt: number;
    pitchRise: number;
    pitchDegrees: number;
    normal: [number, number, number];
    rmseMeters: number;
    pointCount: number;
  }[];
  measurement: {
    horizontalAreaSqFt: number;
    surfaceAreaSqFt: number;
    areaWeightedPitchRise: number;
  } | null;
  limitations: string[];
  rejectionReasons: string[];
};

export type LidarResearchResult = {
  productionEligible: false;
  status: LidarResearchArtifact['status'] | 'unavailable';
  artifact?: LidarResearchArtifact;
  reason?: string;
};
