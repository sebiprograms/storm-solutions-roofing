import { performance } from 'node:perf_hooks';
import { createPostgresLeadDatabase } from '../../src/lib/leads/database';
import { createAddressSearch } from '../../src/lib/address-search';

type BenchmarkResult = {
  countyFips: number;
  address: string;
  kind: string;
  scope: 'scoped' | 'unscoped';
  query: string;
  milliseconds: number;
  found: boolean;
  resolved: boolean;
};

function summarize(rows: { milliseconds: number; found: boolean; resolved: boolean }[]) {
  const durations = rows.map((row) => row.milliseconds).sort((a, b) => a - b);
  return {
    queries: rows.length,
    found: rows.filter((row) => row.found).length,
    resolved: rows.filter((row) => row.resolved).length,
    medianMs: durations[Math.floor(durations.length / 2)],
    p95Ms: durations[Math.floor(durations.length * 0.95)],
    maxMs: durations.at(-1),
  };
}

async function main() {
  const url = process.env.ADDRESS_IMPORT_DATABASE_URL;
  if (!url) throw new Error('Set ADDRESS_IMPORT_DATABASE_URL securely.');
  const database = await createPostgresLeadDatabase(url, process.env.DATABASE_SSL_CA);
  try {
    const search = createAddressSearch(database);
    const samples = await database.query<{
      county_fips: number;
      display_name: string;
      base_name: string;
      city: string;
      postal_code: string;
      number: number;
    }>(`WITH ranked AS (
      SELECT s.*,p.numbers[1] AS number,row_number() OVER(PARTITION BY s.county_fips ORDER BY md5(s.display_name||s.city||s.postal_code)) AS position
      FROM storm_addresses.streets s JOIN storm_addresses.point_groups p ON p.street_id=s.id
      JOIN storm_addresses.active_counties a ON a.county_file_id=p.county_file_id
      WHERE p.extras[1]='' AND length(s.base_name)>7 AND s.display_name ~ ' (DR|LN|ST|RD|CT|AVE|BLVD)$'
    ) SELECT county_fips,display_name,base_name,city,postal_code,number FROM ranked WHERE position<=4 ORDER BY county_fips,position`);
    const fixed = {
      county_fips: 48201,
      display_name: 'WELLSFORD GLEN DR',
      base_name: 'WELLSFORD GLEN',
      city: 'KATY',
      postal_code: '77449',
      number: 21434,
    };
    const results: BenchmarkResult[] = [];
    for (const sample of [fixed, ...samples.rows]) {
      const full = `${sample.number} ${sample.display_name}, ${sample.city}, TX ${sample.postal_code}`;
      const typoAt = Math.max(3, Math.floor(sample.base_name.length / 2));
      const typo = sample.base_name.slice(0, typoAt) + sample.base_name.slice(typoAt + 1);
      const variants = [
        ['full', full],
        [
          'omitted-suffix',
          `${sample.number} ${sample.base_name}, ${sample.city}, TX ${sample.postal_code}`,
        ],
        ['typo', `${sample.number} ${typo}, ${sample.city}, TX ${sample.postal_code}`],
        [
          'partial',
          `${sample.number} ${sample.base_name.slice(0, 8)}, ${sample.city}, TX ${sample.postal_code}`,
        ],
      ];
      for (const scope of ['scoped', 'unscoped'] as const)
        for (const [kind, completeQuery] of variants) {
          const query = scope === 'scoped' ? completeQuery : completeQuery.split(',')[0];
          const started = performance.now();
          const suggestions = await search.search(query);
          const milliseconds = Number((performance.now() - started).toFixed(2));
          const selected = suggestions.find((s) => s.label === full);
          const resolved = selected ? await search.resolve(selected.id) : null;
          results.push({
            countyFips: sample.county_fips,
            address: full,
            kind,
            scope,
            query,
            milliseconds,
            found: !!selected,
            resolved: resolved?.source.countyFips === sample.county_fips,
          });
        }
    }
    console.log(
      JSON.stringify(
        {
          properties: samples.rows.length + 1,
          ...summarize(results),
          byKind: Object.fromEntries(
            [...new Set(results.map((row) => row.kind))].map((kind) => [
              kind,
              summarize(results.filter((row) => row.kind === kind)),
            ]),
          ),
          byScopeAndKind: Object.fromEntries(
            [...new Set(results.map((row) => `${row.scope}/${row.kind}`))].map((kind) => [
              kind,
              summarize(results.filter((row) => `${row.scope}/${row.kind}` === kind)),
            ]),
          ),
          results,
        },
        null,
        2,
      ),
    );
    if (results.some((r) => !r.found || !r.resolved)) process.exitCode = 1;
  } finally {
    await database.close();
  }
}
main().catch(() => {
  console.error('Address benchmark failed; inspect the private database and query logs.');
  process.exitCode = 1;
});
