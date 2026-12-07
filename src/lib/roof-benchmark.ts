import { z } from 'zod';

const label = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^\r\n\t\u0000-\u001f]+$/);
const rowSchema = z
  .object({
    propertyId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9._:-]{1,100}$/),
    split: z.enum(['calibration', 'validation']),
    roofType: label,
    method: label,
    provider: label,
    region: label,
    complexity: label,
    estimatedAreaSqFt: z.number().finite().nonnegative().max(100_000_000),
    verifiedAreaSqFt: z.number().finite().positive().max(100_000_000),
  })
  .strict();

export type RoofBenchmarkRecord = z.infer<typeof rowSchema>;
export type RoofBenchmarkMetrics = {
  count: number;
  uniqueProperties: number;
  mapePercent: number;
  medianApePercent: number;
  rmseSqFt: number;
  maxApePercent: number;
  meanSignedErrorSqFt: number;
  meanSignedPercentageError: number;
  percentWithin5: number;
  percentWithin10: number;
  percentWithin15: number;
};
export type RoofBenchmarkGroup = RoofBenchmarkMetrics & { label: string };
export type RoofBenchmarkSplit = {
  overall: RoofBenchmarkMetrics;
  byMethod: RoofBenchmarkGroup[];
  byProvider: RoofBenchmarkGroup[];
  byRoofType: RoofBenchmarkGroup[];
  byRegion: RoofBenchmarkGroup[];
  byComplexity: RoofBenchmarkGroup[];
  byPropertySize: RoofBenchmarkGroup[];
  cohorts: (RoofBenchmarkMetrics & {
    method: string;
    provider: string;
    roofType: string;
    region: string;
    complexity: string;
    propertySize: string;
  })[];
};
export type RoofBenchmarkReport = {
  recordCount: number;
  uniqueProperties: number;
  calibration: RoofBenchmarkSplit | null;
  validation: RoofBenchmarkSplit | null;
  notes: string[];
};

export class RoofBenchmarkInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoofBenchmarkInputError';
  }
}

export const roofBenchmarkFields = [
  'propertyId',
  'split',
  'roofType',
  'method',
  'provider',
  'region',
  'complexity',
  'estimatedAreaSqFt',
  'verifiedAreaSqFt',
] as const;
const MAX_RECORDS = 10_000;

export function validateRoofBenchmarkRecords(input: unknown): RoofBenchmarkRecord[] {
  if (!Array.isArray(input) || input.length > MAX_RECORDS)
    throw new RoofBenchmarkInputError('Provide an array with at most 10000 benchmark records.');
  const rows: RoofBenchmarkRecord[] = [];
  const properties = new Map<string, { split: RoofBenchmarkRecord['split']; verified: number }>();
  const observations = new Set<string>();
  for (const [index, value] of input.entries()) {
    const parsed = rowSchema.safeParse(value);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0] ?? 'fields';
      throw new RoofBenchmarkInputError(`Benchmark row ${index + 1} has invalid ${String(field)}.`);
    }
    const row = parsed.data;
    const existing = properties.get(row.propertyId);
    if (existing && existing.split !== row.split)
      throw new RoofBenchmarkInputError(
        'A property cannot appear in both calibration and validation.',
      );
    if (existing && existing.verified !== row.verifiedAreaSqFt)
      throw new RoofBenchmarkInputError(
        'Repeated properties must use the same verified reference area.',
      );
    const observation = JSON.stringify([row.propertyId, row.method, row.provider]);
    if (observations.has(observation))
      throw new RoofBenchmarkInputError('Duplicate property, method and provider observation.');
    properties.set(row.propertyId, { split: row.split, verified: row.verifiedAreaSqFt });
    observations.add(observation);
    rows.push(row);
  }
  return rows;
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  const invalid = () => new RoofBenchmarkInputError('Malformed benchmark CSV.');
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
          closedQuote = true;
        }
      } else field += char;
      continue;
    }
    if (char === ',' || char === '\n' || char === '\r') {
      row.push(field);
      field = '';
      closedQuote = false;
      if (char !== ',') {
        if (char === '\r' && text[index + 1] === '\n') index++;
        if (row.some((cell) => cell.trim())) rows.push(row);
        row = [];
        if (rows.length > MAX_RECORDS + 1)
          throw new RoofBenchmarkInputError('Benchmark CSV exceeds 10000 records.');
      }
    } else if (char === '"') {
      if (field || closedQuote) throw invalid();
      quoted = true;
    } else {
      if (closedQuote) {
        if (char.trim()) throw invalid();
      } else field += char;
    }
  }
  if (quoted) throw invalid();
  if (field || row.length || closedQuote) {
    row.push(field);
    if (row.some((cell) => cell.trim())) rows.push(row);
  }
  return rows;
}

export function parseRoofBenchmarkInput(
  input: string,
  format: 'json' | 'csv',
): RoofBenchmarkRecord[] {
  const text = input.replace(/^\uFEFF/, '');
  if (format === 'json') {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      throw new RoofBenchmarkInputError('Malformed benchmark JSON.');
    }
    return validateRoofBenchmarkRecords(value);
  }
  const rows = csvRows(text);
  const header = rows.shift()?.map((cell) => cell.trim());
  if (
    !header ||
    header.length !== roofBenchmarkFields.length ||
    new Set(header).size !== header.length ||
    roofBenchmarkFields.some((field) => !header.includes(field))
  )
    throw new RoofBenchmarkInputError(
      'CSV headers must match the nine documented benchmark fields.',
    );
  return validateRoofBenchmarkRecords(
    rows.map((cells, index) => {
      if (cells.length !== header.length)
        throw new RoofBenchmarkInputError(
          `Benchmark CSV row ${index + 2} has the wrong field count.`,
        );
      return Object.fromEntries(
        header.map((key, column) => {
          const value = cells[column].trim();
          return [
            key,
            key === 'estimatedAreaSqFt' || key === 'verifiedAreaSqFt'
              ? value === ''
                ? Number.NaN
                : Number(value)
              : value,
          ];
        }),
      );
    }),
  );
}

const rounded = (value: number) => Math.round(value * 1_000_000) / 1_000_000;
const PROPERTY_SIZES = ['<2000 sq ft', '2000–<5000 sq ft', '5000–<10000 sq ft', '>=10000 sq ft'];

function propertySize(row: RoofBenchmarkRecord): string {
  const area = row.verifiedAreaSqFt;
  return PROPERTY_SIZES[area < 2000 ? 0 : area < 5000 ? 1 : area < 10000 ? 2 : 3];
}

function metrics(rows: RoofBenchmarkRecord[]): RoofBenchmarkMetrics {
  const signed = rows.map((row) => row.estimatedAreaSqFt - row.verifiedAreaSqFt);
  const signedPercent = signed.map((error, index) => (100 * error) / rows[index].verifiedAreaSqFt);
  const errors = signedPercent.map(Math.abs).sort((a, b) => a - b);
  const count = rows.length;
  const middle = Math.floor(count / 2);
  const within = (threshold: number) =>
    rounded((100 * errors.filter((value) => value <= threshold + 1e-10).length) / count);
  return {
    count,
    uniqueProperties: new Set(rows.map((row) => row.propertyId)).size,
    mapePercent: rounded(errors.reduce((sum, value) => sum + value, 0) / count),
    medianApePercent: rounded(
      count % 2 ? errors[middle] : (errors[middle - 1] + errors[middle]) / 2,
    ),
    rmseSqFt: rounded(Math.sqrt(signed.reduce((sum, value) => sum + value ** 2, 0) / count)),
    maxApePercent: rounded(errors[count - 1]),
    meanSignedErrorSqFt: rounded(signed.reduce((sum, value) => sum + value, 0) / count),
    meanSignedPercentageError: rounded(
      signedPercent.reduce((sum, value) => sum + value, 0) / count,
    ),
    percentWithin5: within(5),
    percentWithin10: within(10),
    percentWithin15: within(15),
  };
}

function grouped(rows: RoofBenchmarkRecord[], key: (row: RoofBenchmarkRecord) => string) {
  const groups = new Map<string, RoofBenchmarkRecord[]>();
  for (const row of rows) {
    const label = key(row);
    const group = groups.get(label) ?? [];
    group.push(row);
    groups.set(label, group);
  }
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function splitReport(rows: RoofBenchmarkRecord[]): RoofBenchmarkSplit | null {
  if (!rows.length) return null;
  const by = (field: 'method' | 'provider' | 'roofType' | 'region' | 'complexity') =>
    grouped(rows, (row) => row[field]).map(([label, values]) => ({ label, ...metrics(values) }));
  return {
    overall: metrics(rows),
    byMethod: by('method'),
    byProvider: by('provider'),
    byRoofType: by('roofType'),
    byRegion: by('region'),
    byComplexity: by('complexity'),
    byPropertySize: PROPERTY_SIZES.flatMap((label) => {
      const values = rows.filter((row) => propertySize(row) === label);
      return values.length ? [{ label, ...metrics(values) }] : [];
    }),
    cohorts: grouped(rows, (row) =>
      JSON.stringify([
        row.method,
        row.provider,
        row.roofType,
        row.region,
        row.complexity,
        propertySize(row),
      ]),
    ).map(([, values]) => ({
      method: values[0].method,
      provider: values[0].provider,
      roofType: values[0].roofType,
      region: values[0].region,
      complexity: values[0].complexity,
      propertySize: propertySize(values[0]),
      ...metrics(values),
    })),
  };
}

export function buildRoofBenchmarkReport(input: unknown): RoofBenchmarkReport {
  const rows = validateRoofBenchmarkRecords(input);
  return {
    recordCount: rows.length,
    uniqueProperties: new Set(rows.map((row) => row.propertyId)).size,
    calibration: splitReport(rows.filter((row) => row.split === 'calibration')),
    validation: splitReport(rows.filter((row) => row.split === 'validation')),
    notes: [
      'Calibration and held-out validation are reported separately; no pooled accuracy is claimed.',
      'Metrics describe only the supplied reference records and do not establish coverage or future accuracy.',
      'Positive signed error means area overestimation; negative means underestimation.',
      'Within-threshold values are percentages of observations with absolute percentage error at or below the threshold.',
      'Overall split metrics count observations; repeated properties across different methods are identified by uniqueProperties.',
      ...(rows.length
        ? []
        : ['No verified records were supplied; no accuracy results are available.']),
    ],
  };
}
