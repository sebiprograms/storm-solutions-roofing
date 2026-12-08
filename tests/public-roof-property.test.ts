import assert from 'node:assert/strict';
import { test } from 'node:test';
import { locatePublicRoofProperty } from '../src/lib/public-roof-property';
import { HCAD_PARCELS_URL, STRATMAP_ADDRESS_URL } from '../src/lib/authoritative-property-match';
import { HOUSTON_TRICOUNTY_PARCELS_URL } from '../src/lib/regional-property-parcels';
import type { ValidatedAddress } from '../src/lib/address-search-contract';
import {
  matchingAddress,
  matchingCandidate,
  matchingMainRing,
  matchingOrigin,
  matchingOtherRing,
  matchingRing,
  matchingParcelFeature,
  matchingSourceFetch,
} from './fixtures/authoritative-property';

function integratedFetch(authoritative = true) {
  const requests: string[] = [];
  const source = matchingSourceFetch(authoritative ? {} : { points: [], parcels: [] });
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    requests.push(url);
    if (url === `${STRATMAP_ADDRESS_URL}/query` || url === `${HCAD_PARCELS_URL}/query`)
      return source(input, init);
    if (url.includes('census.gov')) {
      assert.ok(init?.body instanceof FormData);
      return new Response(
        `"property","100 Test Oak Drive, Katy, TX, 77449","Match","Exact","100 TEST OAK DR, KATY, TX, 77449","${matchingOrigin.longitude + 0.00047},${matchingOrigin.latitude}","123","L"\n`,
      );
    }
    assert.equal(init?.method, 'POST');
    assert.ok(init?.body instanceof URLSearchParams);
    if (url.includes('TxGIO_Building_Footprints'))
      return Response.json({ type: 'FeatureCollection', features: [] });
    if (url.includes('Building_Footprints_2018'))
      return Response.json({
        type: 'FeatureCollection',
        features: [matchingCandidate('2', matchingOtherRing), matchingCandidate('1')].map(
          (candidate, index) => ({
            type: 'Feature',
            properties: { OBJECTID: index === 0 ? 2 : 1, GeomType: 'Building' },
            geometry: {
              type: 'Polygon',
              coordinates: [candidate.footprint.map((point) => [point.longitude, point.latitude])],
            },
          }),
        ),
      });
    if (
      url.includes('conus_naip/ImageServer/query') ||
      url.includes('USGSNAIPPlus/ImageServer/query')
    )
      return Response.json({ features: [] });
    throw new Error('Unexpected integration fixture endpoint.');
  };
  return { fetchImpl, requests };
}

test('the public locator preselects the parcel building before Census and leaves roof area and pitch unmeasured', async () => {
  const { fetchImpl, requests } = integratedFetch();
  const found = await locatePublicRoofProperty(matchingAddress, { fetchImpl, env: {} });
  assert.equal(found.status, 'selection_required');
  assert.equal(found.propertyMatch?.status, 'matched');
  assert.equal(found.propertyMatch?.selectedCandidateId, 'hgac-2018:1:0');
  assert.equal(found.propertyMatch?.addressPointId, '12');
  assert.equal(found.propertyMatch?.parcelId, '1234567890001');
  assert.equal(found.propertyMatch?.addressAcquisitionDate, '2026-07-14');
  assert.equal(found.propertyMatch?.confidence, 'high');
  assert.equal(found.confidence, 'medium');
  assert.deepEqual(found.coordinates, matchingOrigin);
  assert.deepEqual(found.structures?.[0].footprint, matchingMainRing);
  assert.equal(found.structures?.[0].slope, 'medium');
  assert.equal(found.requiresConfirmation, true);
  assert.equal(found.roofAreaSqFt, null);
  assert.equal(found.pitchRise, null);
  assert.ok(found.footprintSqFt! > 0);
  assert.match(found.message, /We found your property/);
  assert.ok(!requests.some((url) => url.includes('census.gov')));
  assert.equal(found.candidates?.length, 2);
  assert.doesNotMatch(found.assumptions.join(' '), /address point may be interpolated/);
  assert.match(found.assumptions.join(' '), /living area are not used as roof area/);
});

test('a Census fallback never preselects even the building under its interpolated coordinate', async () => {
  const { fetchImpl, requests } = integratedFetch(false);
  const found = await locatePublicRoofProperty(matchingAddress, { fetchImpl, env: {} });
  assert.equal(found.status, 'selection_required');
  assert.notEqual(found.propertyMatch?.status, 'matched');
  assert.equal(found.propertyMatch?.selectedCandidateId, undefined);
  assert.equal(found.structures, undefined);
  assert.equal(found.footprint, null);
  assert.equal(found.footprintSqFt, null);
  assert.equal(found.roofAreaSqFt, null);
  assert.equal(found.requiresConfirmation, true);
  assert.equal(found.candidates?.length, 2);
  assert.ok(requests.some((url) => url.includes('census.gov')));
  assert.match(found.attribution.map((source) => source.label).join(' '), /Census/);
  assert.match(found.assumptions.join(' '), /address point may be interpolated/);
});

test('a sparse provider cannot hide two known primary structures on the matched parcel', async () => {
  const source = matchingSourceFetch();
  let fallbackCalls = 0;
  const property = await locatePublicRoofProperty(matchingAddress, {
    env: {},
    fetchImpl: async (url, init) => {
      const value = String(url);
      if (value === `${HCAD_PARCELS_URL}/query` || value === `${STRATMAP_ADDRESS_URL}/query`)
        return source(url, init);
      if (value.includes('TxGIO_Building_Footprints'))
        return Response.json({
          type: 'FeatureCollection',
          features: [matchingMainRing, matchingRing(0.0001, -0.00008, 0.00024, 0.00008)].map(
            (ring, id) => ({
              type: 'Feature',
              properties: { objectid: id, sourceyear: 2024 },
              geometry: {
                type: 'Polygon',
                coordinates: [ring.map((p) => [p.longitude, p.latitude])],
              },
            }),
          ),
        });
      if (value.includes('Building_Footprints_2018') || value.includes('USA_Structures_View')) {
        fallbackCalls++;
        return Response.json({ type: 'FeatureCollection', features: [] });
      }
      return Response.json({ features: [] });
    },
  });
  assert.equal(property.propertyMatch?.status, 'ambiguous');
  assert.equal(property.propertyMatch?.selectedCandidateId, undefined);
  assert.equal(property.structures, undefined);
  assert.equal(fallbackCalls, 0);
});

test('a corroborated Montgomery ZIP difference is retained for confirmation without changing the lead address', async () => {
  const address = { ...matchingAddress, city: 'CONROE', postalCode: '77302' };
  const hint: ValidatedAddress = {
    ...address,
    state: 'TX',
    id: 'postal-fixture',
    label: 'postal-fixture',
    county: 'Montgomery',
    coordinates: matchingOrigin,
    conflictingLocations: false,
    source: {
      collectionId: 'be6d5f05-2f5f-4bb6-9717-1165de96e6cb',
      releaseYear: 2026,
      countyFips: 48339,
      archiveSha256: 'a'.repeat(64),
      sourceOrdinal: 1,
      dateAcquired: '20260714',
      dateUpdatedRaw: '',
      sourceName: 'Synthetic addressing fixture',
      sourceUrl: 'https://example.invalid/public-address-points',
    },
  };
  const fetchImpl: typeof fetch = async (url) => {
    const value = String(url);
    if (value === `${HCAD_PARCELS_URL}/query`) return Response.json({ features: [] });
    if (value.startsWith(`${HOUSTON_TRICOUNTY_PARCELS_URL}/query?`))
      return Response.json({
        features: [
          {
            attributes: {
              OBJECTID: 2,
              PARCEL_ID: 'postal-fixture',
              ADDRESS: '100 Test Oak Dr, Conroe, TX 77301',
              CITY: 'CONROE',
              ZIP_CODE: '77301',
              COUNTY: 'Montgomery',
              STATECLASS: 'A1',
              STACKEDNUM: 1,
              DUPLICATE: 'No',
              UNITS: null,
            },
            geometry: matchingParcelFeature().geometry,
          },
        ],
      });
    if (value.includes('TxGIO_Building_Footprints'))
      return Response.json({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { objectid: 1, sourceyear: 2024 },
            geometry: {
              type: 'Polygon',
              coordinates: [matchingMainRing.map((p) => [p.longitude, p.latitude])],
            },
          },
        ],
      });
    return Response.json({ features: [] });
  };
  const found = await locatePublicRoofProperty(address, {
    validatedAddress: hint,
    fetchImpl,
    env: {},
  });
  assert.equal(found.propertyMatch?.status, 'matched');
  assert.deepEqual(found.propertyMatch?.postalCodeDiscrepancy, {
    submitted: '77302',
    recorded: '77301',
  });
  assert.match(found.assumptions.join(' '), /ZIP 77302.*77301/);
  assert.equal(found.requiresConfirmation, true);
  assert.equal(found.roofAreaSqFt, null);
  assert.equal(address.postalCode, '77302');
  assert.equal(hint.postalCode, '77302');

  const outside = await locatePublicRoofProperty(address, {
    validatedAddress: {
      ...hint,
      coordinates: { ...matchingOrigin, latitude: matchingOrigin.latitude + 0.001 },
    },
    fetchImpl,
    env: {},
  });
  assert.notEqual(outside.propertyMatch?.status, 'matched');
  assert.equal(outside.propertyMatch?.selectedCandidateId, undefined);
});
