import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  HCAD_PARCELS_URL,
  STRATMAP_ADDRESS_URL,
  normalizePropertyAddressForMatching,
  rankAuthoritativeBuildings,
  resolveAuthoritativePropertyAddress,
} from '../src/lib/authoritative-property-match';
import { calculateRoofSurfaceArea } from '../src/lib/roof-estimate';
import type { ValidatedAddress } from '../src/lib/address-search-contract';
import {
  matchingAddress,
  matchingCandidate,
  matchingGarageRing,
  matchingMainRing,
  matchingOrigin,
  matchingOtherRing,
  matchingParcelFeature,
  matchingParcelRing,
  matchingPointFeature,
  matchingResponse,
  matchingRing,
  matchingSourceFetch,
} from './fixtures/authoritative-property';

test('whole numbered street names share ordinal aliases without changing proper street names', () => {
  assert.deepEqual(
    normalizePropertyAddressForMatching({ ...matchingAddress, line1: '100 Second St' }),
    normalizePropertyAddressForMatching({ ...matchingAddress, line1: '100 2nd Street' }),
  );
  assert.equal(
    normalizePropertyAddressForMatching({ ...matchingAddress, line1: '100 First Colony Blvd' })
      ?.streetName,
    'FIRST COLONY',
  );
});

test('approximate federal outlines need strict independent identity evidence for modest parcel-edge mismatch', async () => {
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch(),
  });
  const house = {
    ...matchingCandidate('house', matchingRing(-0.00005, -0.00008, 0.00033, 0.00008)),
    coordinates: matchingOrigin,
    sourceId: 'fema-usa-structures',
    residentialUse: 'single-family' as const,
  };
  const match = rankAuthoritativeBuildings(evidence, [house]);
  assert.equal(match.selectedCandidateId, house.id);
  assert.ok(
    match.rankings[0].parcelOverlapRatio > 0.9 && match.rankings[0].parcelOverlapRatio < 0.98,
  );
  for (const candidate of [
    { ...house, sourceId: 'hgac-2018' },
    { ...house, residentialUse: 'other' as const },
    { ...house, coordinates: { ...matchingOrigin, longitude: matchingOrigin.longitude - 0.0004 } },
    { ...house, footprint: matchingRing(-0.00005, -0.00008, 0.00036, 0.00008) },
  ])
    assert.notEqual(rankAuthoritativeBuildings(evidence, [candidate]).status, 'matched');
  assert.equal(
    rankAuthoritativeBuildings({ ...evidence, addressPoint: null }, [house]).status,
    'ambiguous',
  );
  assert.equal(
    rankAuthoritativeBuildings(evidence, [house, { ...house, id: 'overlapping-house' }]).status,
    'ambiguous',
  );

  const unknown = {
    ...evidence,
    parcel: { ...evidence.parcel!, residential: null },
    addressPoint: {
      ...evidence.addressPoint!,
      coordinates: { ...matchingOrigin, longitude: matchingOrigin.longitude - 0.000071 },
    },
  };
  const containedHouse = { ...house, footprint: matchingMainRing };
  assert.notEqual(rankAuthoritativeBuildings(unknown, [containedHouse]).status, 'matched');
});

test('a saved local source point skips the mutable address API but still requires independent parcel and building evidence', async () => {
  const validatedAddress: ValidatedAddress = {
    ...matchingAddress,
    state: 'TX',
    id: 'fixture',
    label: 'fixture',
    county: 'Harris',
    coordinates: matchingOrigin,
    conflictingLocations: false,
    source: {
      collectionId: 'be6d5f05-2f5f-4bb6-9717-1165de96e6cb',
      releaseYear: 2026,
      countyFips: 48201,
      archiveSha256: 'a'.repeat(64),
      sourceOrdinal: 461743,
      dateAcquired: '2026-07-14',
      dateUpdatedRaw: '',
      sourceName: 'H-GAC',
      sourceUrl: 'https://tnris-data-warehouse.s3.us-east-1.amazonaws.com/fixture.zip',
    },
  };
  const requested: string[] = [];
  const fetchImpl = matchingSourceFetch({ inspect: (url) => requested.push(url) });
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
    validatedAddress,
    fetchImpl,
  });
  assert.equal(
    requested.some((url) => url.includes('/Address_Points/')),
    false,
  );
  assert.ok(requested.some((url) => url.includes('/HCAD/')));
  assert.equal(evidence.addressPoint?.id, `${'a'.repeat(64)}:461743`);
  assert.equal(evidence.addressPoint?.acquisitionDate, '2026-07-14');
  assert.ok(evidence.parcel);
  const candidates = [
    matchingCandidate('main', matchingMainRing),
    matchingCandidate('garage', matchingGarageRing),
    matchingCandidate('neighbor', matchingOtherRing),
  ];
  assert.equal(
    rankAuthoritativeBuildings(evidence, candidates).selectedCandidateId,
    candidates[0].id,
  );
  const pointOnly = await resolveAuthoritativePropertyAddress(matchingAddress, {
    validatedAddress,
    fetchImpl: matchingSourceFetch({ parcels: [] }),
  });
  assert.equal(rankAuthoritativeBuildings(pointOnly, candidates).selectedCandidateId, null);
  const conflicting = await resolveAuthoritativePropertyAddress(matchingAddress, {
    validatedAddress: { ...validatedAddress, conflictingLocations: true },
    fetchImpl,
  });
  assert.equal(conflicting.status, 'ambiguous');
  assert.equal(rankAuthoritativeBuildings(conflicting, candidates).selectedCandidateId, null);
});

test('address normalization preserves directions and matches street suffixes without fuzzy names', () => {
  const canonical = normalizePropertyAddressForMatching({
    ...matchingAddress,
    line1: '100 North Test Oak Drive',
    postalCode: '77449-1234',
  });
  assert.deepEqual(
    canonical,
    normalizePropertyAddressForMatching({ ...matchingAddress, line1: '100 N. Test Oak Dr.' }),
  );
  assert.notDeepEqual(
    canonical,
    normalizePropertyAddressForMatching({ ...matchingAddress, line1: '100 South Test Oak Drive' }),
  );
  assert.equal(
    normalizePropertyAddressForMatching({ ...matchingAddress, line1: '100 24th Street' })
      ?.streetName,
    '24TH',
  );
  assert.equal(
    normalizePropertyAddressForMatching({ ...matchingAddress, line1: '100A Test Oak Dr' })
      ?.numberSuffix,
    'A',
  );
  for (const line1 of [
    '100 Test Oak Dr Apt 2',
    '100 Test Oak Dr #2',
    '100-102 Test Oak Dr',
    '100 1/2 Test Oak Dr',
    '999999999999999999999 Test Oak Dr',
  ])
    assert.equal(normalizePropertyAddressForMatching({ ...matchingAddress, line1 }), null, line1);
});

test('exact source queries are bounded POSTs with no ownership, lot area or living area fields', async () => {
  const requests: string[] = [];
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch({
      inspect(url, init) {
        requests.push(url);
        assert.equal(init?.method, 'POST');
        assert.equal(init?.cache, 'no-store');
        assert.equal(init?.redirect, 'error');
        assert.ok(init?.signal);
        const body = new URLSearchParams(String(init?.body));
        assert.equal(body.get('resultRecordCount'), '16');
        assert.equal(body.get('outSR'), '4326');
        assert.equal(body.get('returnZ'), 'false');
        assert.match(body.get('where')!, /100/);
        assert.match(body.get('where')!, /TEST OAK/);
        assert.match(body.get('where')!, /77449/);
        assert.doesNotMatch(
          body.get('outFields')!,
          /owner|mail|value|land_sqft|living|acreage|\*/i,
        );
        assert.equal(new URL(url).search, '');
      },
    }),
  });
  assert.equal(evidence.status, 'matched');
  assert.equal(evidence.addressPoint?.id, '12');
  assert.equal(evidence.addressPoint?.acquisitionDate, '2026-07-14');
  assert.equal(evidence.parcel?.id, '1234567890001');
  assert.deepEqual(evidence.coordinates, matchingOrigin);
  assert.equal(evidence.attribution.length, 2);
  assert.ok(evidence.searchRadiusMeters >= 50 && evidence.searchRadiusMeters <= 200);
  assert.deepEqual(
    new Set(requests),
    new Set([`${STRATMAP_ADDRESS_URL}/query`, `${HCAD_PARCELS_URL}/query`]),
  );
});

test('exact point and parcel select the contained main house, not a neighboring or detached garage ring', async () => {
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch(),
  });
  const main = matchingCandidate('house');
  const garage = matchingCandidate('garage', matchingGarageRing);
  const neighbor = matchingCandidate('neighbor', matchingOtherRing);
  const matched = rankAuthoritativeBuildings(evidence, [neighbor, garage, main]);
  assert.equal(matched.status, 'matched');
  assert.equal(matched.confidence, 'high');
  assert.equal(matched.selectedCandidateId, main.id);
  assert.equal(matched.rankings.length, 2);
  const selected = matched.rankings.find((rank) => rank.candidateId === main.id)!;
  assert.equal(selected.parcelOverlapRatio, 1);
  assert.equal(selected.addressPointInside, true);
  assert.equal(selected.addressPointDistanceMeters, 0);
  assert.equal(selected.footprintSqFt, main.footprintSqFt);
  assert.ok(calculateRoofSurfaceArea(selected.footprintSqFt, 7)! > selected.footprintSqFt);
  assert.match(matched.reasons.join(' '), /does not establish surveyed roof area/);
});

test('a postal-city alias requires exact street and ZIP corroborated by a point inside the parcel', async () => {
  const alias = matchingParcelFeature({ site_city: 'OTHER MUNICIPALITY' });
  const found = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch({ parcels: [alias] }),
  });
  assert.equal(found.status, 'matched');
  assert.equal(rankAuthoritativeBuildings(found, [matchingCandidate('house')]).status, 'matched');

  for (const options of [
    { points: [], parcels: [alias] },
    { parcels: [matchingParcelFeature({ site_city: 'OTHER MUNICIPALITY', site_zip: '77450' })] },
    { parcels: [matchingParcelFeature({ site_city: 'OTHER MUNICIPALITY', site_str_num: 101 })] },
    {
      parcels: [
        alias,
        matchingParcelFeature({ site_city: 'ANOTHER CITY', HCAD_NUM: '1234567890002' }),
      ],
    },
    { parcels: [matchingParcelFeature({ site_city: 'OTHER MUNICIPALITY' }, matchingOtherRing)] },
  ]) {
    const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
      fetchImpl: matchingSourceFetch(options),
    });
    assert.notEqual(
      rankAuthoritativeBuildings(evidence, [matchingCandidate('house')]).status,
      'matched',
    );
  }
});

test('millimetre parcel vertices are normalized without changing the property boundary', async () => {
  const parcel = matchingParcelFeature();
  const ring = parcel.geometry.rings[0];
  ring.splice(1, 0, [ring[0][0] + 0.00000003, ring[0][1]]);
  const found = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch({ parcels: [parcel] }),
  });
  assert.equal(found.status, 'matched');
  assert.deepEqual(found.parcel?.coordinates[0], matchingParcelRing);
  assert.equal(rankAuthoritativeBuildings(found, [matchingCandidate('house')]).status, 'matched');
});

test('duplicate address points, parcel accounts, units and disagreeing coordinates remain manual', async () => {
  const conflicts = [
    {
      points: [
        matchingPointFeature(),
        matchingPointFeature(
          { objectid: 13 },
          { ...matchingOrigin, longitude: matchingOrigin.longitude + 0.0001 },
        ),
      ],
    },
    { points: [matchingPointFeature({ unit: '2' })] },
    { points: [matchingPointFeature({ county: 'Fort Bend' })] },
    {
      points: [
        matchingPointFeature(
          {},
          { ...matchingOrigin, longitude: matchingOrigin.longitude + 0.0005 },
        ),
      ],
    },
    {
      parcels: [
        matchingParcelFeature(),
        matchingParcelFeature({ OBJECTID: 35, HCAD_NUM: '1234567890002' }),
      ],
    },
  ];
  for (const conflict of conflicts) {
    const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
      fetchImpl: matchingSourceFetch(conflict),
    });
    assert.equal(evidence.status, 'ambiguous');
    const ranked = rankAuthoritativeBuildings(evidence, [matchingCandidate('house')]);
    assert.equal(ranked.status, 'ambiguous');
    assert.equal(ranked.selectedCandidateId, null);
  }
});

test('wrong address components and malformed geometry cannot manufacture an authoritative selection', async () => {
  const cases = [
    {
      points: [matchingPointFeature({ st_predir: 'S', full_addr: '100 S TEST OAK DR' })],
      parcels: [matchingParcelFeature({ site_str_pfx: 'S' })],
    },
    {
      points: [matchingPointFeature({ post_code: '77449EVIL' })],
      parcels: [matchingParcelFeature({ site_zip: '77449EVIL' })],
    },
    {
      points: [matchingPointFeature({ add_number: '101', full_addr: '101 TEST OAK DR' })],
      parcels: [matchingParcelFeature({ site_str_num: 101 })],
    },
  ];
  for (const fixtures of cases) {
    const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
      fetchImpl: matchingSourceFetch(fixtures),
    });
    assert.equal(evidence.status, 'unavailable');
    assert.equal(
      rankAuthoritativeBuildings(evidence, [matchingCandidate('house')]).selectedCandidateId,
      null,
    );
  }
  const malformed = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch({
      parcels: [
        {
          ...matchingParcelFeature(),
          geometry: {
            rings: [
              [
                [-95.7, 29.8],
                [-95.69, 29.8],
              ],
            ],
          },
        },
      ],
    }),
  });
  assert.equal(malformed.status, 'ambiguous');
  assert.equal(
    rankAuthoritativeBuildings(malformed, [matchingCandidate('house')]).selectedCandidateId,
    null,
  );
});

test('known truncated or oversized sources block auto-selection even when the other source matches', async () => {
  for (const mode of ['partial', 'limit', 'bytes'] as const) {
    const fetchImpl: typeof fetch = async (input) => {
      if (String(input) === `${HCAD_PARCELS_URL}/query`)
        return matchingResponse([matchingParcelFeature()]);
      if (mode === 'partial')
        return matchingResponse([matchingPointFeature()], { exceededTransferLimit: true });
      if (mode === 'limit')
        return matchingResponse(
          Array.from({ length: 16 }, (_, i) => matchingPointFeature({ objectid: i + 1 })),
        );
      return new Response('{}', { headers: { 'Content-Length': '1000001' } });
    };
    const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, { fetchImpl });
    assert.equal(evidence.status, 'ambiguous', mode);
    assert.equal(
      rankAuthoritativeBuildings(evidence, [matchingCandidate('house')]).selectedCandidateId,
      null,
    );
  }
});

test('a single exact residential parcel may identify one dominant house during an address-point outage', async () => {
  const fetchImpl: typeof fetch = async (input) =>
    String(input) === `${STRATMAP_ADDRESS_URL}/query`
      ? new Response('Upstream diagnostic not for customers', { status: 503 })
      : matchingResponse([matchingParcelFeature()]);
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, { fetchImpl });
  assert.equal(evidence.status, 'matched');
  assert.equal(evidence.addressPoint, null);
  const matched = rankAuthoritativeBuildings(evidence, [
    matchingCandidate('house'),
    matchingCandidate('garage', matchingGarageRing),
  ]);
  assert.equal(matched.selectedCandidateId, matchingCandidate('house').id);
  assert.equal(matched.rankings[0].addressPointDistanceMeters, null);
  assert.equal(JSON.stringify(evidence).includes('Upstream diagnostic'), false);
  const absent = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: async () => new Response('', { status: 503 }),
  });
  assert.equal(absent.status, 'unavailable');
  assert.equal(rankAuthoritativeBuildings(absent, []).status, 'unavailable');
});

test('nonresidential, inactive, stacked or condominium records and multiple primary houses need manual review', async () => {
  for (const attributes of [
    { state_class: 'F1' },
    { activeAccount_flag: 'N' },
    { Stacked: 1 },
    { CONDO_FLAG: 'Y' },
  ]) {
    const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
      fetchImpl: matchingSourceFetch({ parcels: [matchingParcelFeature(attributes)] }),
    });
    assert.equal(
      rankAuthoritativeBuildings(evidence, [matchingCandidate('house')]).selectedCandidateId,
      null,
    );
  }
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch({
      points: [
        matchingPointFeature(
          {},
          { ...matchingOrigin, longitude: matchingOrigin.longitude - 0.00015 },
        ),
      ],
    }),
  });
  const houses = [
    matchingCandidate('one', matchingRing(-0.00023, -0.0001, -0.00008, 0.0001)),
    matchingCandidate('two', matchingRing(0.00008, -0.0001, 0.00023, 0.0001)),
  ];
  assert.equal(rankAuthoritativeBuildings(evidence, houses).status, 'ambiguous');
});

test('cross-parcel, intersecting and address-point-in-garage evidence cannot preselect a wrong house', async () => {
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch(),
  });
  assert.equal(
    rankAuthoritativeBuildings(evidence, [
      matchingCandidate('crossing', matchingRing(-0.0002, -0.0002, 0.0004, 0.0002)),
    ]).status,
    'ambiguous',
  );
  assert.equal(
    rankAuthoritativeBuildings(evidence, [
      matchingCandidate('one'),
      matchingCandidate('duplicate', matchingMainRing),
    ]).status,
    'ambiguous',
  );
  const pointInGarage = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch({
      points: [
        matchingPointFeature(
          {},
          {
            latitude: matchingOrigin.latitude + 0.00015,
            longitude: matchingOrigin.longitude + 0.00015,
          },
        ),
      ],
    }),
  });
  assert.equal(
    rankAuthoritativeBuildings(pointInGarage, [
      matchingCandidate('house'),
      matchingCandidate('garage', matchingGarageRing),
    ]).status,
    'ambiguous',
  );
  assert.equal(
    rankAuthoritativeBuildings(evidence, [
      { ...matchingCandidate('unknown'), sourceId: 'unsupported' },
    ]).status,
    'unavailable',
  );
});

test('a tiny exterior neighbor sliver does not block the contained house with or without an address point', async () => {
  const house = matchingCandidate('house');
  const neighbor = matchingCandidate(
    'neighbor-sliver',
    matchingRing(0.0002975, -0.00004, 0.0004375, 0.00004),
  );
  for (const points of [[matchingPointFeature()], []]) {
    const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
      fetchImpl: matchingSourceFetch({ points }),
    });
    const matched = rankAuthoritativeBuildings(evidence, [neighbor, house]);
    assert.equal(matched.selectedCandidateId, house.id);
    assert.equal(matched.confidence, 'high');
    const sliver = matched.rankings.find((rank) => rank.candidateId === neighbor.id)!;
    assert.ok(sliver.parcelOverlapRatio > 0 && sliver.parcelOverlapRatio <= 0.02);
    assert.ok(sliver.parcelOverlapRatio * sliver.footprintSqFt < 40);
  }
});

test('neighbor tolerance cannot hide meaningful crossings, large overlaps or a point identifying the neighbor', async () => {
  const house = matchingCandidate('house');
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch(),
  });
  for (const footprint of [
    matchingRing(0.000286, -0.00004, 0.000426, 0.00004),
    matchingRing(0.000294, -0.0001, 0.000894, 0.0001),
  ]) {
    const crossing = matchingCandidate('crossing', footprint);
    const matched = rankAuthoritativeBuildings(evidence, [house, crossing]);
    assert.equal(matched.selectedCandidateId, null);
    assert.match(matched.reasons[0], /crosses the matched parcel/);
  }

  const pointInSliver = {
    latitude: matchingOrigin.latitude,
    longitude: matchingOrigin.longitude + 0.000294,
  };
  const conflicting = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch({ points: [matchingPointFeature({}, pointInSliver)] }),
  });
  assert.equal(conflicting.status, 'matched');
  const neighbor = matchingCandidate(
    'pointed-neighbor-sliver',
    matchingRing(0.0002925, -0.00001, 0.0006925, 0.00001),
  );
  const matched = rankAuthoritativeBuildings(conflicting, [house, neighbor]);
  assert.equal(matched.selectedCandidateId, null);
  const sliver = matched.rankings.find((rank) => rank.candidateId === neighbor.id)!;
  assert.equal(sliver.addressPointInside, true);
  assert.ok(sliver.parcelOverlapRatio < 0.02);
  assert.ok(sliver.parcelOverlapRatio * sliver.footprintSqFt < 40);
});

test('a clearly interior address point corroborates the house despite a small exterior neighbor overlap', async () => {
  const house = matchingCandidate('house');
  const neighbor = matchingCandidate(
    'neighbor',
    matchingRing(0.000294, -0.00004, 0.000434, 0.00004),
  );
  const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
    fetchImpl: matchingSourceFetch(),
  });
  assert.equal(
    rankAuthoritativeBuildings(evidence, [house, neighbor]).selectedCandidateId,
    house.id,
  );
  assert.equal(
    rankAuthoritativeBuildings({ ...evidence, addressPoint: null }, [house, neighbor]).status,
    'ambiguous',
  );

  const federalHouse = {
    ...house,
    sourceId: 'fema-usa-structures',
    residentialUse: 'single-family' as const,
  };
  const unknown = { ...evidence, parcel: { ...evidence.parcel!, residential: null } };
  assert.equal(
    rankAuthoritativeBuildings(unknown, [federalHouse, neighbor]).selectedCandidateId,
    house.id,
  );
  assert.equal(
    rankAuthoritativeBuildings(unknown, [{ ...federalHouse, residentialUse: 'other' }, neighbor])
      .status,
    'ambiguous',
  );
  assert.equal(
    rankAuthoritativeBuildings({ ...unknown, parcel: { ...unknown.parcel!, residential: false } }, [
      federalHouse,
    ]).status,
    'ambiguous',
  );
});

test('impossible or future acquisition dates are omitted without inventing source age', async () => {
  for (const date_acq of ['2026-02-30', '2999-01-01', 'not a date']) {
    const evidence = await resolveAuthoritativePropertyAddress(matchingAddress, {
      fetchImpl: matchingSourceFetch({ points: [matchingPointFeature({ date_acq })] }),
    });
    assert.equal(evidence.status, 'matched');
    assert.equal(evidence.addressPoint?.acquisitionDate, undefined);
  }
});

test('the bounded cache deduplicates public lookups and returns isolated copies', async () => {
  const address = { ...matchingAddress, line1: '900 Cache Oak Dr' };
  let requests = 0;
  const fetchImpl: typeof fetch = async (input) => {
    requests++;
    return String(input) === `${STRATMAP_ADDRESS_URL}/query`
      ? matchingResponse([
          matchingPointFeature({
            add_number: '900',
            st_name: 'CACHE OAK',
            full_addr: '900 CACHE OAK DR',
          }),
        ])
      : matchingResponse([
          matchingParcelFeature({ site_str_num: 900, site_str_name: 'CACHE OAK' }),
        ]);
  };
  const [first, second] = await Promise.all([
    resolveAuthoritativePropertyAddress(address, { fetchImpl, cache: true }),
    resolveAuthoritativePropertyAddress(address, { fetchImpl, cache: true }),
  ]);
  assert.equal(requests, 2);
  first.parcel!.coordinates[0][0].latitude = 0;
  assert.deepEqual(second.parcel?.coordinates[0], matchingParcelRing);
  const third = await resolveAuthoritativePropertyAddress(address, { fetchImpl, cache: true });
  assert.equal(requests, 2);
  assert.deepEqual(third.parcel?.coordinates[0], matchingParcelRing);
});
