import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizePropertyAddressForMatching } from '../src/lib/authoritative-property-match';
import {
  FBCAD_PUBLIC_PARCELS_URL,
  HOUSTON_TRICOUNTY_PARCELS_URL,
  lookupRegionalPropertyParcel,
} from '../src/lib/regional-property-parcels';
import {
  matchingAddress,
  matchingOrigin,
  matchingParcelFeature,
  matchingResponse,
} from './fixtures/authoritative-property';

const address = normalizePropertyAddressForMatching(matchingAddress)!;
const base = {
  address,
  addressPoint: { coordinates: matchingOrigin, county: 'Fort Bend' },
  normalizeAddress: normalizePropertyAddressForMatching,
};
const geometry = matchingParcelFeature().geometry;
const native = (extra: Record<string, unknown> = {}) => ({
  attributes: {
    OBJECTID: 1,
    PROPNUMBER: '001-002-003',
    SITUS: '100 Test Oak Dr, Katy, TX 77449',
    SITUSSNO: '100',
    SITUSSNM: 'Test Oak',
    SITUSSTP: 'DR',
    SITUSAPT: null,
    Building_SPTB_Code: 'A1',
    Land_State_Code: null,
    ...extra,
  },
  geometry,
});
const city = (extra: Record<string, unknown> = {}) => ({
  attributes: {
    OBJECTID: 2,
    PARCEL_ID: '001-002-003',
    ADDRESS: '100 Test Oak Drive, Katy, TX 77449',
    CITY: null,
    ZIP_CODE: null,
    COUNTY: 'Fort Bend',
    STATECLASS: 'A1',
    STACKEDNUM: 1,
    DUPLICATE: 'No',
    UNITS: null,
    ...extra,
  },
  geometry,
});

test('regional queries use a bounded exact-point GET and exclude unrelated appraisal data', async () => {
  const result = await lookupRegionalPropertyParcel({
    ...base,
    fetchImpl: async (input, init) => {
      const url = new URL(String(input));
      assert.equal(url.origin + url.pathname, `${FBCAD_PUBLIC_PARCELS_URL}/query`);
      assert.equal(init?.method ?? 'GET', 'GET');
      assert.equal(init?.cache, 'no-store');
      assert.equal(init?.redirect, 'error');
      assert.ok(init?.signal);
      assert.equal(url.searchParams.get('resultRecordCount'), '16');
      assert.equal(url.searchParams.get('geometryType'), 'esriGeometryPoint');
      assert.equal(url.searchParams.get('distance'), null);
      assert.equal(url.searchParams.get('outSR'), '4326');
      assert.deepEqual(JSON.parse(url.searchParams.get('geometry')!), {
        x: matchingOrigin.longitude,
        y: matchingOrigin.latitude,
        spatialReference: { wkid: 4326 },
      });
      assert.doesNotMatch(url.searchParams.get('outFields')!, /owner|value|living|acreage|\*/i);
      return matchingResponse([native()]);
    },
  });
  assert.equal(result.status, 'matched');
  assert.equal(result.parcel?.sourceId, 'fbcad');
  assert.equal(result.parcel?.id, '001-002-003');
  assert.equal(result.parcel?.residential, true);
  assert.equal(result.parcel?.address.postalCode, '77449');
});

test('the official tri-county source can supply a complete record during an FBCAD outage', async () => {
  const calls: string[] = [];
  const result = await lookupRegionalPropertyParcel({
    ...base,
    fetchImpl: async (input) => {
      const url = String(input).split('?')[0];
      calls.push(url);
      return url.startsWith(FBCAD_PUBLIC_PARCELS_URL)
        ? new Response('', { status: 503 })
        : matchingResponse([city()]);
    },
  });
  assert.deepEqual(calls, [
    `${FBCAD_PUBLIC_PARCELS_URL}/query`,
    `${HOUSTON_TRICOUNTY_PARCELS_URL}/query`,
  ]);
  assert.equal(result.status, 'matched');
  assert.equal(result.parcel?.sourceId, 'houston-tricounty');
  assert.equal(result.parcel?.residential, true);
});

test('duplicate, incomplete and malformed exact regional records cannot select a parcel', async () => {
  for (const response of [
    () => matchingResponse([native(), native({ PROPNUMBER: 'other' })]),
    () => matchingResponse([native()], { exceededTransferLimit: true }),
    () => new Response('{}', { headers: { 'Content-Length': '1000001' } }),
    () => matchingResponse([{ ...native(), geometry: { rings: [[[3000000, 13000000]]] } }]),
    () =>
      matchingResponse([native({ SITUSAPT: '2', SITUS: '100 Test Oak Dr Apt 2, Katy, TX 77449' })]),
  ]) {
    const result = await lookupRegionalPropertyParcel({
      ...base,
      fetchImpl: async () => response(),
    });
    assert.equal(result.status, 'ambiguous');
    assert.equal(result.parcel, undefined);
  }
});

test('known commercial, stacked or multi-unit regional records are never classified as single family', async () => {
  const commercial = await lookupRegionalPropertyParcel({
    ...base,
    fetchImpl: async () => matchingResponse([native({ Building_SPTB_Code: 'F1' })]),
  });
  assert.equal(commercial.parcel?.residential, false);
  for (const attributes of [
    { STACKEDNUM: 2 },
    { STACKEDNUM: null },
    { UNITS: '2' },
    { DUPLICATE: 'Yes' },
    { STATECLASS: 'F1' },
  ]) {
    const result = await lookupRegionalPropertyParcel({
      ...base,
      addressPoint: { ...base.addressPoint, county: 'Montgomery' },
      fetchImpl: async () => matchingResponse([city({ COUNTY: 'Montgomery', ...attributes })]),
    });
    assert.equal(result.parcel?.residential, false);
  }
});

test('county, ZIP, house and street directions stay exact while postal-city aliases may differ', async () => {
  for (const attributes of [
    { COUNTY: 'Harris' },
    { ADDRESS: '101 Test Oak Dr, Katy, TX 77449' },
    { ADDRESS: '100 Test Oak Dr, Katy, TX 77450' },
    { ADDRESS: '100 N Test Oak Dr, Katy, TX 77449' },
  ]) {
    const result = await lookupRegionalPropertyParcel({
      ...base,
      addressPoint: { ...base.addressPoint, county: 'Montgomery' },
      fetchImpl: async () => matchingResponse([city({ COUNTY: 'Montgomery', ...attributes })]),
    });
    assert.equal(result.parcel, undefined);
  }
  const alias = await lookupRegionalPropertyParcel({
    ...base,
    addressPoint: { ...base.addressPoint, county: 'Montgomery' },
    fetchImpl: async () =>
      matchingResponse([city({ COUNTY: 'Montgomery', CITY: 'Different postal city' })]),
  });
  assert.equal(alias.status, 'matched');
});

test('absent classifications remain unknown only when all available unit and stack checks pass', async () => {
  const nativeUnknown = await lookupRegionalPropertyParcel({
    ...base,
    fetchImpl: async () => matchingResponse([native({ Building_SPTB_Code: null })]),
  });
  assert.equal(nativeUnknown.parcel?.residential, null);
  for (const attributes of [{}, { UNITS: '2' }, { STACKEDNUM: 2 }]) {
    const result = await lookupRegionalPropertyParcel({
      ...base,
      addressPoint: { ...base.addressPoint, county: 'Montgomery' },
      fetchImpl: async () =>
        matchingResponse([city({ COUNTY: 'Montgomery', STATECLASS: null, ...attributes })]),
    });
    assert.equal(result.parcel?.residential, Object.keys(attributes).length ? false : null);
  }
});

test('a Montgomery postal discrepancy preserves both records only for one corroborated A1 parcel', async () => {
  const submitted = normalizePropertyAddressForMatching({
    ...matchingAddress,
    city: 'Conroe',
    postalCode: '77302',
  })!;
  const options = {
    ...base,
    address: submitted,
    addressPoint: { ...base.addressPoint, county: 'Montgomery' },
  };
  const record = city({
    COUNTY: 'Montgomery',
    ADDRESS: '100 Test Oak Dr, Conroe, TX 77301',
    CITY: 'Conroe',
    ZIP_CODE: '77301',
  });
  const found = await lookupRegionalPropertyParcel({
    ...options,
    fetchImpl: async () => matchingResponse([record]),
  });
  assert.equal(found.status, 'matched');
  assert.equal(found.parcel?.residential, true);
  assert.equal(found.parcel?.address.postalCode, '77301');
  assert.equal(submitted.postalCode, '77302');

  for (const extra of [
    { ADDRESS: '101 Test Oak Dr, Conroe, TX 77301' },
    { ADDRESS: '100 N Test Oak Dr, Conroe, TX 77301' },
    { ADDRESS: '100 Test Oak Dr, Willis, TX 77301', CITY: 'Willis' },
    { ADDRESS: '100 Test Oak Dr, Conroe, TX 77401', ZIP_CODE: '77401' },
    { ZIP_CODE: '77302' },
    { COUNTY: 'Harris' },
    { STATECLASS: 'F1' },
    { STATECLASS: null },
    { STACKEDNUM: 2 },
    { STACKEDNUM: null },
    { UNITS: '2' },
    { DUPLICATE: 'Yes' },
  ]) {
    const rejected = await lookupRegionalPropertyParcel({
      ...options,
      fetchImpl: async () =>
        matchingResponse([{ ...record, attributes: { ...record.attributes, ...extra } }]),
    });
    assert.notEqual(rejected.status, 'matched');
    assert.equal(rejected.parcel, undefined);
  }
  const multiple = await lookupRegionalPropertyParcel({
    ...options,
    fetchImpl: async () => matchingResponse([record, city({ PARCEL_ID: 'second' })]),
  });
  assert.equal(multiple.status, 'ambiguous');
});

test('Brazoria makes no outgoing regional query until a permitted source is available', async () => {
  let calls = 0;
  const result = await lookupRegionalPropertyParcel({
    ...base,
    addressPoint: { ...base.addressPoint, county: 'Brazoria' },
    fetchImpl: async () => {
      calls++;
      return matchingResponse([]);
    },
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.parcel, undefined);
  assert.equal(calls, 0);
});

test('unsupported counties, invalid query tokens and cancelled work make no regional requests', async () => {
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls++;
    return matchingResponse([]);
  };
  for (const options of [
    { addressPoint: { ...base.addressPoint, county: 'Waller' } },
    { address: { ...address, number: "100' OR 1=1" } },
    { signal: AbortSignal.abort() },
  ])
    assert.equal(
      (await lookupRegionalPropertyParcel({ ...base, ...options, fetchImpl })).status,
      'unavailable',
    );
  assert.equal(calls, 0);
});
