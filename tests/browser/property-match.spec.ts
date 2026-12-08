import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type {
  EstimatorSnapshot,
  RoofProperty,
  RoofStructure,
} from '../../src/lib/estimator-contract';
import { calculateRoofSurfaceArea, footprintAreaSqFt } from '../../src/lib/roof-estimate';
import { PROPERTY_MATCH_VERSION } from '../../src/lib/property-match-policy';

const STYLE_URL =
  'https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery';
const address = '123 Example Drive, Houston, TX 77001';

// Synthetic network fixtures exercise the confirmation experience and exact saved geometry.
// They do not establish live address matching or imagery quality.
function propertyFixture(matched = true): RoofProperty {
  const firstRing = [
    { latitude: 29.75, longitude: -95.36 },
    { latitude: 29.75, longitude: -95.35985 },
    { latitude: 29.75015, longitude: -95.35985 },
    { latitude: 29.75015, longitude: -95.36 },
    { latitude: 29.75, longitude: -95.36 },
  ];
  const secondRing = firstRing.map((point) => ({ ...point, longitude: point.longitude + 0.0004 }));
  const candidates = [firstRing, secondRing].map((footprint, index) => ({
    id: `independent-candidate-${index + 1}`,
    coordinates: { latitude: 29.750075, longitude: -95.359925 + index * 0.0004 },
    footprint,
    footprintSqFt: footprintAreaSqFt(footprint)!,
    sourceLabel: 'Independent browser footprint fixture',
    sourceUrl: 'https://example.invalid/independent-footprints',
  }));
  return {
    status: 'selection_required',
    coordinates: candidates[0].coordinates,
    footprintSqFt: matched ? candidates[0].footprintSqFt : null,
    footprint: matched ? firstRing : null,
    roofAreaSqFt: null,
    pitchRise: null,
    confidence: 'medium',
    source: 'Independent browser footprint fixture',
    sourceUrl: 'https://example.invalid/independent-footprints',
    attribution: [
      { label: 'Public address and parcel fixture', url: 'https://example.invalid/address-parcel' },
    ],
    assumptions: ['The slope remains an assumption and must be inspected professionally.'],
    message: matched
      ? 'A reliable address and parcel match is available.'
      : 'Choose your building.',
    requiresConfirmation: true,
    propertyMatch: {
      version: PROPERTY_MATCH_VERSION,
      status: matched ? 'matched' : 'ambiguous',
      confidence: matched ? 'high' : 'low',
      ...(matched ? { selectedCandidateId: candidates[0].id } : {}),
      parcelId: 'synthetic-parcel-only',
      reasons: matched
        ? ['An exact address and parcel contain this independent outline.']
        : ['Multiple possible buildings.'],
    },
    structures: matched
      ? [
          {
            id: 'matched-main-roof',
            name: 'Main Roof',
            footprint: firstRing,
            candidateId: candidates[0].id,
            slope: 'medium',
          },
        ]
      : [],
    candidates,
    imagery: {
      id: 'permitted-browser-fixture',
      label: 'Permitted editing imagery fixture',
      tiles: ['https://example.invalid/confirmation-imagery/{z}/{x}/{y}.png'],
      attribution: 'Permitted editing imagery fixture',
      sourceUrl: 'https://example.invalid/editing-imagery',
      maxNativeZoom: 19,
    },
  };
}

async function fixtureSession(
  page: Page,
  provider: 'arcgis' | 'maplibre',
  matched = true,
  legacy?: 'public' | 'licensed',
  refreshedProperty: RoofProperty = propertyFixture(),
) {
  const property = propertyFixture(matched);
  if (legacy) {
    const oldRoof = property.candidates![1];
    delete property.propertyMatch;
    property.status = 'located';
    property.measurementMethod =
      legacy === 'public' ? 'confirmed-footprint-and-slope' : 'licensed-roof-measurement';
    property.structures = [
      {
        id: 'legacy-roof',
        name: 'Main Roof',
        candidateId: oldRoof.id,
        footprint: oldRoof.footprint,
        slope: 'medium',
      },
    ];
    property.footprint = oldRoof.footprint;
    property.footprintSqFt = oldRoof.footprintSqFt;
    property.roofAreaSqFt = 3200;
    property.pitchRise = 7;
    property.requiresConfirmation = false;
    property.confirmedOutline = true;
  }
  let snapshot: EstimatorSnapshot = {
    leadId: randomUUID(),
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    address,
    stage: legacy ? 'completed' : 'property_located',
    property,
    estimate: legacy
      ? {
          status: 'completed',
          material: 'asphalt-shingles',
          footprintSqFt: property.footprintSqFt!,
          roofAreaSqFt: property.roofAreaSqFt,
          pitchRise: 7,
          priceLow: 10000,
          priceHigh: 18000,
          currency: 'USD',
          wastePercent: 0,
          confidence: 'medium',
          assumptions: ['Synthetic legacy saved quote.'],
          pricingVersion: 'legacy-browser-fixture',
          message: 'Saved preliminary estimate.',
        }
      : null,
  };
  const submissions: { structures: RoofStructure[]; footprintConfirmed: boolean }[] = [];
  const rechecks: object[] = [];
  let leadPosts = 0;
  const tile = await sharp({
    create: { width: 256, height: 256, channels: 3, background: '#777e69' },
  })
    .png()
    .toBuffer();
  await page.route(`${STYLE_URL}?**`, (route) =>
    route.fulfill({
      json: {
        version: 8,
        sources: {
          imagery: {
            type: 'raster',
            tiles: ['https://example.invalid/confirmation-imagery/{z}/{x}/{y}.png'],
            tileSize: 256,
            maxzoom: 19,
            attribution: 'Synthetic imagery integration fixture',
          },
        },
        layers: [{ id: 'imagery', type: 'raster', source: 'imagery' }],
      },
    }),
  );
  await page.route('https://example.invalid/confirmation-imagery/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: tile }),
  );
  await page.route('**/api/estimator/map-config', (route) =>
    route.fulfill({
      json: {
        ok: true,
        configuration:
          provider === 'arcgis'
            ? {
                provider,
                arcgisApiKey: 'browser-fixture-only-not-a-real-arcgis-key',
                measurementSwitchAllowed: true,
              }
            : { provider, measurementSwitchAllowed: false },
      },
    }),
  );
  await page.route('**/api/estimator/session', (route) =>
    route.fulfill({ json: { ok: true, active: true, estimation: snapshot } }),
  );
  await page.route('**/api/estimator/leads', (route) => {
    leadPosts++;
    return route.abort();
  });
  await page.route('**/api/estimator/property', (route) => {
    rechecks.push(route.request().postDataJSON());
    snapshot = {
      ...snapshot,
      stage: 'property_located',
      property: refreshedProperty,
      estimate: null,
    };
    return route.fulfill({ json: { ok: true, estimation: snapshot } });
  });
  await page.route('**/api/estimator/estimate', async (route) => {
    const input = route.request().postDataJSON();
    submissions.push(input);
    const structure = input.structures[0] as RoofStructure;
    const footprintSqFt = footprintAreaSqFt(structure.footprint)!;
    const pitchRise = structure.slope === 'steep' ? 10 : 7;
    const roofAreaSqFt = calculateRoofSurfaceArea(footprintSqFt, pitchRise)!;
    snapshot = {
      ...snapshot,
      stage: 'completed',
      property: {
        ...snapshot.property!,
        status: 'located',
        structures: input.structures,
        footprint: structure.footprint,
        footprintSqFt,
        roofAreaSqFt,
        pitchRise,
        requiresConfirmation: false,
        confirmedOutline: true,
      },
      estimate: {
        status: 'completed',
        material: input.material,
        footprintSqFt,
        roofAreaSqFt,
        pitchRise,
        priceLow: 10000,
        priceHigh: 18000,
        currency: 'USD',
        wastePercent: 0,
        confidence: 'medium',
        assumptions: ['Preliminary browser fixture, not a contractor quote.'],
        pricingVersion: 'browser-fixture',
        message: 'Preliminary estimate ready.',
      },
    };
    await route.fulfill({ json: { ok: true, estimation: snapshot } });
  });
  return { property, submissions, rechecks, snapshot: () => snapshot, leadPosts: () => leadPosts };
}

async function openSavedQuote(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Instant free quote', exact: true }).click();
  return page.locator('#roof-quote-dialog');
}

test('a legacy public quote can recheck its property on the same lead and requires a fresh confirmation', async ({
  page,
}) => {
  const fixture = await fixtureSession(page, 'arcgis', true, 'public');
  const leadId = fixture.snapshot().leadId;
  let dialog = await openSavedQuote(page);
  await expect(dialog.getByRole('region', { name: 'Preliminary roofing estimate' })).toBeVisible();
  expect(fixture.rechecks).toHaveLength(0);
  await page.reload();
  dialog = await openSavedQuote(page);
  await expect(dialog.getByRole('region', { name: 'Preliminary roofing estimate' })).toBeVisible();
  expect(fixture.rechecks).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Recheck property match', exact: true }).click();
  await expect(
    dialog.getByRole('heading', { name: 'We found your property', exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Preliminary roofing estimate' })).toHaveCount(0);
  await expect(dialog.getByLabel('Roofing material', { exact: true })).toHaveCount(0);
  expect(fixture.snapshot().leadId).toBe(leadId);
  expect(fixture.snapshot().estimate).toBeNull();
  expect(fixture.rechecks).toEqual([{ retry: true }]);
  expect(fixture.leadPosts()).toBe(0);
  expect(fixture.submissions).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Confirm and continue', exact: true }).click();
  await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
  await expect(dialog.getByRole('region', { name: 'Preliminary roofing estimate' })).toBeVisible();
  expect(fixture.snapshot().leadId).toBe(leadId);
  expect(fixture.submissions).toHaveLength(1);
  expect(fixture.submissions[0].structures[0].footprint).toEqual(
    propertyFixture().candidates![0].footprint,
  );
  expect(fixture.leadPosts()).toBe(0);
  await expect(
    dialog.getByRole('button', { name: 'Recheck property match', exact: true }),
  ).toHaveCount(0);
});

test('a licensed measurement is never offered the public property recheck', async ({ page }) => {
  const fixture = await fixtureSession(page, 'arcgis', true, 'licensed');
  const dialog = await openSavedQuote(page);
  await expect(dialog.getByRole('region', { name: 'Preliminary roofing estimate' })).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Recheck property match', exact: true }),
  ).toHaveCount(0);
  expect(fixture.rechecks).toHaveLength(0);
  expect(fixture.leadPosts()).toBe(0);
});

test('postal ZIP differences are disclosed before confirmation without changing the selected address', async ({
  page,
}) => {
  const fixture = await fixtureSession(page, 'arcgis');
  fixture.property.propertyMatch!.postalCodeDiscrepancy = {
    submitted: '77001',
    recorded: '77002',
  };
  const leadId = fixture.snapshot().leadId;
  const dialog = await openSavedQuote(page);
  const notice = dialog.getByText(
    'Your selected address uses ZIP 77001; public parcel records list 77002. Confirm the highlighted property; our team can verify the mailing ZIP.',
    { exact: true },
  );
  await expect(notice).toBeVisible();
  const confirm = dialog.getByRole('button', { name: 'Confirm and continue', exact: true });
  await expect(confirm).toBeEnabled();
  expect(
    await notice.evaluate((element) => {
      const button = element.parentElement!.querySelector('button')!;
      return Boolean(element.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
  ).toBe(true);
  await expect(dialog.getByText(address, { exact: true })).toBeVisible();
  await confirm.click();
  await expect(dialog.getByLabel('Roofing material', { exact: true })).toBeVisible();
  await expect(dialog.getByText(address, { exact: true })).toBeVisible();
  expect(fixture.snapshot().address).toBe(address);
  expect(fixture.snapshot().leadId).toBe(leadId);
  expect(fixture.leadPosts()).toBe(0);
  expect(fixture.submissions).toHaveLength(0);
});

test('an older failed match refreshes once on resume and highlights the saved matched roof', async ({
  page,
}) => {
  const fixture = await fixtureSession(page, 'arcgis', false);
  delete fixture.property.propertyMatch!.version;
  const leadId = fixture.snapshot().leadId;
  const dialog = await openSavedQuote(page);
  await expect(
    dialog.getByRole('heading', { name: 'We found your property', exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Confirm and continue', exact: true }),
  ).toBeEnabled();
  await expect(dialog.getByText('Main Roof', { exact: true })).toBeVisible();
  expect(fixture.rechecks).toEqual([{ retry: true }]);
  expect(fixture.leadPosts()).toBe(0);
  expect(fixture.snapshot().leadId).toBe(leadId);
  await dialog.getByRole('button', { name: 'Close roofing estimator' }).click();
  await page.getByRole('button', { name: 'Instant free quote', exact: true }).click();
  await expect(
    dialog.getByRole('button', { name: 'Confirm and continue', exact: true }),
  ).toBeVisible();
  expect(fixture.rechecks).toHaveLength(1);
});

test('a current unsuccessful match stays manual and can explicitly recheck without an automatic loop', async ({
  page,
}) => {
  const fixture = await fixtureSession(page, 'arcgis', false, undefined, propertyFixture(false));
  delete fixture.property.propertyMatch!.version;
  const dialog = await openSavedQuote(page);
  const recheck = dialog.getByRole('button', { name: 'Recheck property match', exact: true });
  await expect.poll(() => fixture.rechecks.length).toBe(1);
  await expect(recheck).toBeEnabled();
  expect(fixture.rechecks).toEqual([{ retry: true }]);
  await dialog.getByRole('button', { name: 'Close roofing estimator' }).click();
  await page.getByRole('button', { name: 'Instant free quote', exact: true }).click();
  await expect(recheck).toBeEnabled();
  expect(fixture.rechecks).toHaveLength(1);
  await recheck.click();
  await expect(recheck).toBeEnabled();
  expect(fixture.rechecks).toEqual([{ retry: true }, { retry: true }]);
  expect(fixture.leadPosts()).toBe(0);
  expect(fixture.submissions).toHaveLength(0);
});

for (const provider of ['arcgis', 'maplibre'] as const) {
  for (const width of [390, 1440]) {
    test.describe(`${provider} property confirmation at ${width}px`, () => {
      test.use({
        viewport: { width, height: width === 390 ? 844 : 1000 },
        deviceScaleFactor: width === 390 ? 3 : 1,
        isMobile: width === 390,
        hasTouch: width === 390,
      });

      test('a matched home requires confirmation, then prices the exact outline without another selection', async ({
        page,
      }) => {
        const fixture = await fixtureSession(page, provider);
        const dialog = await openSavedQuote(page);
        await expect(
          dialog.getByRole('heading', { name: 'We found your property', exact: true }),
        ).toBeVisible();
        await expect(dialog.getByText(address, { exact: true })).toBeVisible();
        await expect(dialog.getByLabel('Roofing material', { exact: true })).toHaveCount(0);
        await expect(
          dialog.getByText('Choose a building from the list', { exact: true }),
        ).toHaveCount(0);
        expect(fixture.submissions).toHaveLength(0);
        await dialog.getByRole('button', { name: 'Confirm and continue', exact: true }).click();
        await expect(dialog.getByLabel('Roofing material', { exact: true })).toBeVisible();
        await expect(dialog.getByText('Property confirmed', { exact: true })).toBeVisible();
        await expect(dialog.getByRole('checkbox', { name: /This outline matches/ })).toHaveCount(0);
        await dialog.getByRole('radio', { name: 'Steep', exact: true }).check();
        await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
        await expect(
          dialog.getByRole('region', { name: 'Preliminary roofing estimate' }),
        ).toBeVisible();
        expect(fixture.submissions).toHaveLength(1);
        expect(fixture.submissions[0].footprintConfirmed).toBe(true);
        expect(fixture.submissions[0].structures).toEqual([
          { ...fixture.property.structures![0], slope: 'steep' },
        ]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
      });

      test('changing the property unlocks secondary selection and requires a fresh confirmation', async ({
        page,
      }) => {
        const fixture = await fixtureSession(page, provider);
        const dialog = await openSavedQuote(page);
        await expect(
          dialog.getByRole('button', { name: 'Confirm and continue', exact: true }),
        ).toBeEnabled();
        await dialog
          .getByRole('button', { name: 'Change property selection', exact: true })
          .click();
        await expect(
          dialog.getByRole('heading', { name: 'We found your property', exact: true }),
        ).toHaveCount(0);
        await expect(dialog.getByRole('checkbox', { name: /This outline matches/ })).toBeDisabled();
        await dialog.getByText('Choose a building from the list', { exact: true }).click();
        await dialog.getByRole('button', { name: 'Building 2', exact: true }).click();
        const confirmation = dialog.getByRole('checkbox', { name: /This outline matches/ });
        await expect(confirmation).not.toBeChecked();
        await confirmation.check();
        await dialog.getByRole('button', { name: 'Calculate my estimate', exact: true }).click();
        await expect(
          dialog.getByRole('region', { name: 'Preliminary roofing estimate' }),
        ).toBeVisible();
        expect(fixture.submissions).toHaveLength(1);
        expect(fixture.submissions[0].structures[0].candidateId).toBe(
          fixture.property.candidates![1].id,
        );
        expect(fixture.submissions[0].structures[0].footprint).toEqual(
          fixture.property.candidates![1].footprint,
        );
      });
    });
  }

  test(`${provider} retains manual selection for an ambiguous address`, async ({ page }) => {
    await fixtureSession(page, provider, false);
    const dialog = await openSavedQuote(page);
    await expect(
      dialog.getByRole('heading', { name: 'Is this your roof?', exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Confirm and continue', exact: true }),
    ).toHaveCount(0);
    await expect(
      dialog.getByRole('heading', { name: 'We found your property', exact: true }),
    ).toHaveCount(0);
    await expect(dialog.getByRole('checkbox', { name: /This outline matches/ })).toBeDisabled();
    await dialog.getByText('Choose a building from the list', { exact: true }).click();
    await dialog.getByRole('button', { name: 'Building 1', exact: true }).click();
    await expect(dialog.getByRole('checkbox', { name: /This outline matches/ })).toBeEnabled();
  });
}
