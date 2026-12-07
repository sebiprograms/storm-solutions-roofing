import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { createPGliteLeadDatabase, type LeadDatabase } from '../src/lib/leads/database';
import { migrateAddressDatabase } from '../src/lib/address-schema';
import { createAddressSearch } from '../src/lib/address-search';
import { createLeadService, LeadServiceError } from '../src/lib/leads/service';
import { createEstimatorHandlers } from '../src/lib/leads/http';
import { mergeStreetGroups, parsePreparedManifest } from '../scripts/stratmap/import';
import {
  normalizeAddressText,
  normalizeStreetSearch,
  parseAddressSearchQuery,
} from '../src/lib/address-normalization';

test('address search normalizes aliases without stripping the real street name', () => {
  assert.equal(normalizeStreetSearch('North Wellsford Glen Drive'), 'N WELLSFORD GLN DR');
  assert.equal(normalizeStreetSearch('Wellsford Glen'), 'WELLSFORD GLN');
  assert.equal(normalizeStreetSearch('N. Wellsford Glen Dr.'), 'N WELLSFORD GLN DR');
  assert.equal(normalizeStreetSearch('County Road 56'), normalizeStreetSearch('CR56'));
  assert.equal(normalizeStreetSearch('Farm to Market Road 529'), normalizeStreetSearch('FM529'));
  assert.equal(normalizeStreetSearch('Ranch to Market 1431'), normalizeStreetSearch('RM 1431'));
  assert.equal(normalizeStreetSearch('US Highway 290'), normalizeStreetSearch('US290'));
  assert.equal(normalizeAddressText("O’BRIEN'S  Côte"), 'OBRIENS COTE');
  assert.notEqual(normalizeStreetSearch('N Main St'), normalizeStreetSearch('S Main St'));
});

test('address queries accept complete or partial streets but do not repair house numbers', () => {
  assert.deepEqual(parseAddressSearchQuery('21434 Wellsford Glen, Katy, TX 77449'), {
    number: 21434,
    numberPrefix: '21434',
    numberSuffix: '',
    street: 'WELLSFORD GLN',
    city: 'KATY',
    postalCode: '77449',
    unit: '',
  });
  assert.equal(parseAddressSearchQuery('2143 Wellsf')?.numberPrefix, '2143');
  assert.equal(parseAddressSearchQuery('100A Test Oak Drive Unit 5')?.numberSuffix, 'A');
  assert.equal(parseAddressSearchQuery('100A Test Oak Drive Unit 5')?.street, 'TEST OAK DR');
  assert.equal(parseAddressSearchQuery('100A Test Oak Drive Unit 5')?.unit, '5');
  for (const input of [
    '',
    '21434',
    '123 a',
    '0 Main St',
    '-1 Main St',
    '1-10 Main St',
    '1 Main\u0000St',
    '1 '.repeat(100),
  ])
    assert.equal(parseAddressSearchQuery(input), null, input);
});

async function fixture(database: LeadDatabase) {
  const release = await database.query<{ id: number }>(
    `INSERT INTO storm_addresses.releases(collection_id,release_year,acquisition_date,published_date,license)
     VALUES('be6d5f05-2f5f-4bb6-9717-1165de96e6cb',2026,'2026-03-18','2026-07-28','CC0-1.0') RETURNING id`,
  );
  const county = await database.query<{ id: number }>(
    `INSERT INTO storm_addresses.county_files(release_id,county_fips,county_name,sha256,source_url,
      compressed_bytes,uncompressed_bytes,raw_records,indexed_records)
     VALUES($1,48201,'Harris',$2,$3,100,1000,8,8) RETURNING id`,
    [
      release.rows[0].id,
      'a'.repeat(64),
      'https://tnris-data-warehouse.s3.us-east-1.amazonaws.com/LCD/collection/stratmap-2026-address-points/items/shp/stratmap-2026-address-point-harris_48201_shp.zip',
    ],
  );
  const countyId = county.rows[0].id;
  await database.query('INSERT INTO storm_addresses.active_counties VALUES(48201,$1)', [countyId]);
  const source = await database.query<{ id: number }>(
    `INSERT INTO storm_addresses.source_metadata(county_file_id,source_name,date_acquired,date_updated_raw)
     VALUES($1,'Houston-Galveston Area Council','20260714','20210615') RETURNING id`,
    [countyId],
  );
  async function street(
    display: string,
    base: string,
    numbers: number[],
    extras = numbers.map(() => ''),
    coordinates = numbers.map((_, index) => ({
      latitude: 29.855689688 + index * 0.00001,
      longitude: -95.726330628,
    })),
  ) {
    const row = await database.query<{ id: number }>(
      `INSERT INTO storm_addresses.streets(county_fips,display_name,base_name,search_name,search_base,city,postal_code)
       VALUES(48201,$1,$2,$3,$4,'KATY','77449') RETURNING id`,
      [display, base, normalizeStreetSearch(display), normalizeStreetSearch(base)],
    );
    const id = row.rows[0].id;
    const group = {
      street_id: id,
      county_file_id: countyId,
      numbers,
      latitudes_e7: coordinates.map((point) => Math.round(point.latitude * 10_000_000)),
      longitudes_e7: coordinates.map((point) => Math.round(point.longitude * 10_000_000)),
      source_ids: numbers.map(() => source.rows[0].id),
      source_rows: numbers.map((_, index) => 461743 + index),
      extras,
    };
    await database.query(
      `INSERT INTO storm_addresses.point_groups SELECT * FROM jsonb_populate_record(NULL::storm_addresses.point_groups,$1::jsonb)`,
      [JSON.stringify(group)],
    );
    return id;
  }
  const wellsfordId = await street('WELLSFORD GLEN DR', 'WELLSFORD GLEN', [21434, 21430, 21436]);
  await street('WELSFORD GLEN DR', 'WELSFORD GLEN', [900]);
  await street(
    'TEST OAK DR',
    'TEST OAK',
    [100, 100],
    ['', ''],
    [
      { latitude: 29.8, longitude: -95.7 },
      { latitude: 29.8003, longitude: -95.7002 },
    ],
  );
  await street(
    'UNIT EXAMPLE ST',
    'UNIT EXAMPLE',
    [200, 200],
    [JSON.stringify(['', '', '', '4']), JSON.stringify(['', '', '', '5A'])],
  );
  await street('CR 56', 'CR 56', [300]);
  return { countyId, wellsfordId, releaseId: release.rows[0].id };
}

function observeQueries(connection: LeadDatabase, statements: string[]): LeadDatabase {
  return {
    ...connection,
    async query<T extends Record<string, unknown>>(sql: string, parameters?: unknown[]) {
      statements.push(sql);
      return connection.query<T>(sql, parameters);
    },
    transaction(work) {
      return connection.transaction((next) => work(observeQueries(next, statements)));
    },
  };
}

test('the packed local index supports omitted suffixes, typos, provenance and safe stale references', async (t) => {
  const database = await createPGliteLeadDatabase();
  try {
    const search = createAddressSearch(database);
    assert.equal(await search.status(), false);
    await migrateAddressDatabase(database);
    assert.equal(await search.status(), false);
    const ids = await fixture(database);
    assert.equal(await search.status(), true);

    await t.test(
      'normal unscoped prefixes avoid fuzzy SQL and retain the short statement budget',
      async () => {
        const statements: string[] = [];
        const fastSearch = createAddressSearch(observeQueries(database, statements));
        for (const query of ['21434 Wellsford Glen', '21434 Wellsf']) {
          statements.length = 0;
          assert.equal((await fastSearch.search(query))[0]?.line1, '21434 WELLSFORD GLEN DR');
          assert.equal(statements.filter((sql) => sql.includes('WITH candidates')).length, 1);
          assert.ok(statements.some((sql) => sql.includes("'750ms'")));
          assert.ok(
            statements.every(
              (sql) =>
                !sql.includes('extensions.similarity') &&
                !sql.includes('OPERATOR(extensions.%)') &&
                !sql.includes("'2000ms'"),
            ),
          );
        }
      },
    );

    await t.test(
      'a matching street without the requested number falls through to bounded fuzzy matching without ZIP hints',
      async () => {
        const statements: string[] = [];
        const fallbackSearch = createAddressSearch(observeQueries(database, statements));
        const rows = await fallbackSearch.search('900 Wellsford Glen');
        assert.equal(rows[0]?.line1, '900 WELSFORD GLEN DR');
        const candidates = statements.filter((sql) => sql.includes('WITH candidates'));
        assert.equal(candidates.length, 2);
        assert.equal(candidates[0].includes('OPERATOR(extensions.%)'), false);
        assert.equal(candidates[1].includes('OPERATOR(extensions.%)'), true);
        assert.ok(statements.some((sql) => sql.includes("'2000ms'")));
        assert.ok(statements.some((sql) => sql.includes("'0.28'")));
        assert.equal((await fallbackSearch.search('21433 Wellsford Glen')).length, 0);
      },
    );

    await t.test(
      'real Wellsford source address is found from a partial name, missing suffix or typo',
      async () => {
        for (const query of [
          '21434 Wellsf',
          '21434 Wellsford Glen',
          '21434 Wellsford Glen Drive',
          '21434 Welsford Glen',
          '21434 Wellsford Glen Dr, Katy, TX 77449',
        ]) {
          const rows = await search.search(query);
          assert.equal(rows[0]?.line1, '21434 WELLSFORD GLEN DR', query);
          assert.equal(rows[0]?.label, '21434 WELLSFORD GLEN DR, KATY, TX 77449');
          assert.deepEqual(
            Object.keys(rows[0]).sort(),
            ['city', 'county', 'id', 'label', 'line1', 'postalCode', 'state'].sort(),
          );
        }
        assert.equal((await search.search('21433 Wellsford Glen')).length, 0);
        assert.ok(
          (await search.search('2143 Wellsford')).some((row) => row.line1.startsWith('21434 ')),
        );
        assert.equal((await search.search('21434 Wellsford Glen Dr, Katy, TX 77001')).length, 0);
      },
    );

    await t.test(
      'streets with unrelated house numbers cannot crowd a valid fuzzy address out of the candidate bound',
      async () => {
        await database.query(
          `WITH inserted AS (
        INSERT INTO storm_addresses.streets(county_fips,display_name,base_name,search_name,search_base,city,postal_code)
        SELECT 48201,'WELLSFORD GLEN DR','WELLSFORD GLEN','WELLSFORD GLN DR','WELLSFORD GLN','CROWDING FIXTURE '||n,'77449'
        FROM generate_series(1,96) AS n RETURNING id
      ) INSERT INTO storm_addresses.point_groups(street_id,county_file_id,numbers,latitudes_e7,longitudes_e7,source_ids,source_rows,extras)
        SELECT inserted.id,$1,ARRAY[123],ARRAY[298556897],ARRAY[-957263306],ARRAY[p.source_ids[1]],ARRAY[p.source_rows[1]],ARRAY['']
        FROM inserted CROSS JOIN storm_addresses.point_groups p WHERE p.street_id=$2`,
          [ids.countyId, ids.wellsfordId],
        );
        const rows = await search.search('900 Wellsford Glen');
        assert.equal(rows[0]?.line1, '900 WELSFORD GLEN DR');
        assert.ok(rows.length <= 8);
        assert.equal((await search.search('901 Wellsford Glen')).length, 0);
      },
    );

    await t.test(
      'public references contain no coordinates and internal resolution retains source evidence',
      async () => {
        const [suggestion] = await search.search('21434 Wellsford Glen');
        assert.deepEqual(JSON.parse(Buffer.from(suggestion.id, 'base64url').toString()), [
          ids.wellsfordId,
          ids.countyId,
          1,
        ]);
        const resolved = await search.resolve(suggestion.id);
        assert.ok(resolved);
        assert.equal(resolved.source.collectionId, 'be6d5f05-2f5f-4bb6-9717-1165de96e6cb');
        assert.equal(resolved.source.sourceOrdinal, 461743);
        assert.equal(resolved.source.dateAcquired, '20260714');
        assert.equal(resolved.source.dateUpdatedRaw, '20210615');
        assert.equal(resolved.coordinates.latitude, 29.8556897);
        assert.equal(resolved.coordinates.longitude, -95.7263306);
        assert.equal(resolved.conflictingLocations, false);
        for (const value of [
          'not-an-id',
          suggestion.id + '=',
          Buffer.from(JSON.stringify([ids.wellsfordId, ids.countyId, 0])).toString('base64url'),
          Buffer.from(JSON.stringify([999999, ids.countyId, 1])).toString('base64url'),
          Buffer.from(JSON.stringify([ids.wellsfordId, ids.countyId, 9999])).toString('base64url'),
        ])
          assert.equal(await search.resolve(value), null);
      },
    );

    await t.test(
      'conflicting locations stay ambiguous and units remain complete and searchable',
      async () => {
        const conflicting = await search.search('100 Test Oak');
        assert.equal(conflicting.length, 1);
        assert.equal((await search.resolve(conflicting[0].id))?.conflictingLocations, true);
        const units = await search.search('200 Unit Example Street Apt 5');
        assert.equal(units.length, 1);
        assert.equal(units[0].line1, '200 UNIT EXAMPLE ST UNIT 5A');
        assert.equal((await search.search('300 County Road 56'))[0]?.line1, '300 CR 56');
      },
    );

    await t.test(
      'private address tables are readable but not writable by the runtime role',
      async () => {
        await database.exec('SET ROLE storm_leads_app');
        try {
          assert.equal(
            (await search.search('21434 Wellsford'))[0]?.line1,
            '21434 WELLSFORD GLEN DR',
          );
          await assert.rejects(
            database.query('DELETE FROM storm_addresses.streets'),
            /permission denied/,
          );
        } finally {
          await database.exec('RESET ROLE');
        }
      },
    );

    await t.test(
      'a validated selection gates contact creation and is saved before lookup and CRM delivery',
      async () => {
        const [suggestion] = await search.search('21434 Wellsford Glen');
        const address = {
          line1: suggestion.line1,
          city: suggestion.city,
          state: suggestion.state,
          postalCode: suggestion.postalCode,
        };
        let lookedUp = false;
        const service = createLeadService({
          db: database,
          env: { NODE_ENV: 'test', ADDRESS_AUTOCOMPLETE_ENABLED: 'true' },
          locateProperty: async (savedAddress, validated) => {
            lookedUp = true;
            assert.deepEqual(savedAddress, address);
            assert.equal(validated?.source.sourceOrdinal, 461743);
            assert.ok(
              (await database.query('SELECT validated_address FROM storm_leads.leads')).rows[0]
                .validated_address,
            );
            assert.equal(
              (await database.query('SELECT id FROM storm_leads.outbox')).rows.length,
              2,
            );
            throw new Error('No external geographic requests in this test.');
          },
        });
        const input = {
          name: 'Address Fixture',
          email: 'address@example.invalid',
          phone: '7135550111',
          address,
          service: 'roofing-estimate',
          source: 'instant_estimate',
          consent: true as const,
          requestId: randomUUID(),
          attribution: { sourcePath: '/' },
        };
        for (const bad of [
          { ...input },
          { ...input, addressSelectionId: 'not-an-id' },
          {
            ...input,
            addressSelectionId: suggestion.id,
            address: { ...address, line1: '21436 WELLSFORD GLEN DR' },
          },
        ])
          await assert.rejects(
            service.startEstimator(bad),
            (error: unknown) => error instanceof LeadServiceError && error.status === 400,
          );
        assert.equal((await database.query('SELECT id FROM storm_leads.leads')).rows.length, 0);
        assert.equal(lookedUp, false);
        const started = await service.startEstimator({
          ...input,
          addressSelectionId: suggestion.id,
        });
        assert.equal(lookedUp, false);
        const saved = await service.findLead(started.estimation.leadId);
        assert.equal(saved?.validatedAddress?.coordinates.latitude, 29.8556897);
        assert.equal(saved?.validatedAddress?.source.archiveSha256, 'a'.repeat(64));
        assert.equal(JSON.stringify(started.estimation).includes('coordinates'), false);
        await service.locateProperty(started.token);
        assert.equal(lookedUp, true);
      },
    );

    await t.test(
      'the public search endpoint exposes suggestions only and rejects foreign requests before reading the index',
      async () => {
        let reads = 0;
        const env = {
          NODE_ENV: 'test',
          SITE_URL: 'https://address.example',
          ADDRESS_AUTOCOMPLETE_ENABLED: 'true',
          LEAD_RATE_LIMIT_SECRET: 'test-address-search-rate-limit',
        };
        const service = createLeadService({ db: database, env });
        const handlers = createEstimatorHandlers({
          env,
          getService: async () => service,
          getAddressSearch: async () => {
            reads++;
            return search;
          },
        });
        const request = (origin = env.SITE_URL, query = '21434 Welsford Glen') =>
          new Request(`${env.SITE_URL}/api/estimator/addresses?q=${encodeURIComponent(query)}`, {
            headers: {
              origin,
              'sec-fetch-site': 'same-origin',
              'x-forwarded-for': '198.51.100.87',
            },
          });
        assert.equal((await handlers.addresses(request('https://foreign.example'))).status, 403);
        assert.equal(reads, 0);
        const response = await handlers.addresses(request());
        assert.equal(response.status, 200);
        assert.match(response.headers.get('cache-control') ?? '', /no-store/);
        const body = await response.json();
        assert.equal(body.suggestions[0].line1, '21434 WELLSFORD GLEN DR');
        assert.equal(JSON.stringify(body).includes('latitude'), false);
        assert.equal(JSON.stringify(body).includes('archiveSha256'), false);
        assert.deepEqual(
          (
            await (
              await handlers.addresses(
                request(env.SITE_URL, "21434 '); DROP TABLE storm_leads.leads;--"),
              )
            ).json()
          ).suggestions,
          [],
        );
      },
    );

    await t.test(
      'retired street rows cannot crowd a current address out of the bounded candidate limit',
      async () => {
        await database.query(`INSERT INTO storm_addresses.streets(county_fips,display_name,base_name,search_name,search_base,city,postal_code)
        SELECT 48201,'WELLSFORD GLEN','WELLSFORD GLEN','WELLSFORD GLN','WELLSFORD GLN','OLD LOCALITY '||n,'77449'
        FROM generate_series(1,96) AS n`);
        assert.equal(
          (await search.search('21434 Wellsford Glen'))[0]?.line1,
          '21434 WELLSFORD GLEN DR',
        );
      },
    );

    await t.test('switching the active source file invalidates an earlier selection', async () => {
      const [suggestion] = await search.search('21434 Wellsford');
      const newer = await database.query<{ id: number }>(
        `INSERT INTO storm_addresses.county_files(release_id,county_fips,county_name,sha256,source_url,compressed_bytes,uncompressed_bytes,raw_records)
         VALUES($1,48201,'Harris',$2,'https://example.invalid/new-source.zip',100,1000,8) RETURNING id`,
        [ids.releaseId, 'b'.repeat(64)],
      );
      await database.query(
        'UPDATE storm_addresses.active_counties SET county_file_id=$1 WHERE county_fips=48201',
        [newer.rows[0].id],
      );
      assert.equal(await search.resolve(suggestion.id), null);
      assert.deepEqual(await search.search('21434 Wellsford'), []);
      assert.equal(await search.status(), false);
    });
  } finally {
    await database.close();
  }
});

test('source street decomposition collisions retain all points and source references', () => {
  const base = {
    countyFips: 48071 as const,
    street: 'TEST OAK DR',
    streetBase: 'TEST OAK',
    city: 'ANAHUAC',
    postalCode: '77514',
    numbers: [100],
    latitudesE7: [298000000],
    longitudesE7: [-947000000],
    sourceKeys: [0],
    sourceRows: [1],
    extras: [''],
  };
  const result = mergeStreetGroups([
    structuredClone(base),
    {
      ...structuredClone(base),
      streetBase: 'TEST OAK DR',
      numbers: [102],
      sourceRows: [2],
      duplicateRefs: { '0': [[1, 3]] },
    },
  ]);
  assert.equal(result.mergedGroups, 1);
  assert.deepEqual(result.groups[0].numbers, [100, 102]);
  assert.deepEqual(result.groups[0].duplicateRefs, { '1': [[1, 3]] });
});

test('future releases retain a missing source acquisition date as unknown instead of refusing all counties', () => {
  const manifest = parsePreparedManifest({
    formatVersion: 1,
    collectionId: 'be6d5f05-2f5f-4bb6-9717-1165de96e6cb',
    coordinateSystem: 'EPSG:4326',
    coordinateScale: 10000000,
    groupsFile: 'groups.jsonl',
    groupsSha256: 'a'.repeat(64),
    groupsBytes: 1,
    collectionMetadata: {
      acquisition_date: '2026-03-18',
      publication_date: '2026-07-28',
      license_abbreviation: 'CC0-1.0',
    },
    counties: [
      {
        countyFips: 48071,
        county: 'Chambers',
        archiveSha256: 'a'.repeat(64),
        sourceUrl: 'https://tnris-data-warehouse.s3.us-east-1.amazonaws.com/test.zip',
        compressedBytes: 1,
        uncompressedBytes: 1,
        counters: { sourceRows: 1, acceptedPoints: 1, rejectedRows: 0 },
      },
    ],
    sourceGroups: [
      { key: 0, countyFips: 48071, source: 'H-GAC', dateAcquired: null, dateUpdatedRaw: '' },
    ],
  });
  assert.equal(manifest.sourceGroups[0].dateAcquired, '');
});
