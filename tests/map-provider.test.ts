import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { getRoofMapConfiguration } from '../src/lib/roof-map-provider';
import { createPGliteLeadDatabase, type LeadDatabase } from '../src/lib/leads/database';
import { createEstimatorHandlers, ESTIMATOR_COOKIE } from '../src/lib/leads/http';
import { createLeadService, ESTIMATOR_IDLE_MS } from '../src/lib/leads/service';

const browserKey = 'AIza_synthetic_browser_key_for_tests_123';
const env = {
  NODE_ENV: 'production',
  SITE_URL: 'https://roof.example',
  GOOGLE_MAPS_BROWSER_API_KEY: browserKey,
};
const fallback = { provider: 'maplibre', measurementSwitchAllowed: false };
let database: LeadDatabase;
let time = Date.now();
let client = 0;

before(async () => {
  database = await createPGliteLeadDatabase();
});
after(async () => {
  await database.close();
});
beforeEach(async () => {
  time = Date.now();
  await database.exec(
    'TRUNCATE storm_leads.leads, storm_leads.submission_keys, storm_leads.estimator_sessions, storm_leads.events, storm_leads.outbox, storm_leads.rate_limits CASCADE',
  );
});

function mapRequest(cookie?: string, headers: HeadersInit = {}, ip = `192.0.2.${++client}`) {
  const requestHeaders = new Headers({ origin: env.SITE_URL, 'x-forwarded-for': ip });
  if (cookie) requestHeaders.set('cookie', cookie);
  new Headers(headers).forEach((value, name) => requestHeaders.set(name, value));
  return new Request(`${env.SITE_URL}/api/estimator/map-config`, {
    method: 'GET',
    headers: requestHeaders,
  });
}

function assertPrivate(response: Response) {
  assert.equal(response.headers.get('cache-control'), 'no-store, private');
  assert.equal(response.headers.get('vary'), 'Cookie');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('access-control-allow-origin'), null);
}

async function captured() {
  const service = createLeadService({ db: database, env, now: () => time });
  const handlers = createEstimatorHandlers({
    env,
    getService: async () => service,
    now: () => time,
  });
  const response = await handlers.leads(
    new Request(`${env.SITE_URL}/api/estimator/leads`, {
      method: 'POST',
      headers: {
        origin: env.SITE_URL,
        'content-type': 'application/json',
        'x-forwarded-for': `192.0.2.${++client}`,
      },
      body: JSON.stringify({
        name: 'Map Configuration Test',
        email: 'map-config@example.invalid',
        phone: '7135550193',
        address: { line1: '123 Example Street', city: 'Houston', state: 'TX', postalCode: '77001' },
        consent: true,
        requestId: randomUUID(),
        website: '',
        startedAt: time - 5000,
      }),
    }),
  );
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(JSON.stringify(body).includes(browserKey), false);
  const setCookie = response.headers.get('set-cookie')!;
  assert.match(setCookie, /HttpOnly; SameSite=Strict/);
  assert.match(setCookie, /Secure/);
  return {
    service,
    handlers,
    cookie: setCookie.split(';')[0],
    leadId: body.estimation.leadId as string,
  };
}

test('map configuration validates the browser key and only allows an explicitly licensed editor switch', () => {
  for (const provider of [undefined, 'auto', 'google']) {
    assert.deepEqual(getRoofMapConfiguration({ ...env, ROOF_MAP_PROVIDER: provider }), {
      provider: 'google',
      googleMapsApiKey: browserKey,
      measurementSwitchAllowed: false,
    });
  }
  assert.deepEqual(
    getRoofMapConfiguration({
      ...env,
      GOOGLE_MAPS_BROWSER_API_KEY: `  ${browserKey}\n`,
      GOOGLE_MAPS_LINKED_EDITOR_LICENSE_CONFIRMED: 'true',
    }),
    { provider: 'google', googleMapsApiKey: browserKey, measurementSwitchAllowed: true },
  );
  for (const confirmed of ['TRUE', 'false', '1', ' true ']) {
    assert.equal(
      getRoofMapConfiguration({ ...env, GOOGLE_MAPS_LINKED_EDITOR_LICENSE_CONFIRMED: confirmed })
        .measurementSwitchAllowed,
      false,
    );
  }
  for (const provider of ['maplibre', 'invalid', 'https://other.example', '', 'GOOGLE']) {
    assert.deepEqual(
      getRoofMapConfiguration({
        ...env,
        ROOF_MAP_PROVIDER: provider,
        GOOGLE_MAPS_LINKED_EDITOR_LICENSE_CONFIRMED: 'true',
        GOOGLE_MAPS_SCRIPT_URL: 'https://other.example/unsafe.js',
      }),
      fallback,
    );
  }
  for (const key of [
    undefined,
    '',
    'short',
    'x'.repeat(201),
    'https://other.example/key',
    'a'.repeat(20) + '<script>',
    'a'.repeat(20) + '\u0000',
  ]) {
    assert.deepEqual(
      getRoofMapConfiguration({ ...env, GOOGLE_MAPS_BROWSER_API_KEY: key }),
      fallback,
    );
  }
  for (const length of [20, 200]) {
    assert.equal(
      getRoofMapConfiguration({ GOOGLE_MAPS_BROWSER_API_KEY: 'a'.repeat(length) }).provider,
      'google',
    );
  }
});

test('missing/malformed sessions, foreign origins and declared GET bodies cannot initialize storage or expose a key', async () => {
  let storageCalls = 0;
  const handlers = createEstimatorHandlers({
    env,
    getService: async () => {
      storageCalls++;
      throw new Error(`Sensitive configuration must not escape: ${browserKey}`);
    },
  });
  for (const cookie of [
    undefined,
    `${ESTIMATOR_COOKIE}=invalid`,
    `${ESTIMATOR_COOKIE}=${'a'.repeat(42)}`,
  ]) {
    const response = await handlers.mapConfiguration(mapRequest(cookie));
    assert.equal(response.status, 401);
    assertPrivate(response);
    assert.equal((await response.text()).includes(browserKey), false);
  }
  const token = `${ESTIMATOR_COOKIE}=${'a'.repeat(43)}`;
  const rejectedOrigins: Record<string, string>[] = [
    { origin: 'https://other.example' },
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
    { origin: 'null' },
  ];
  for (const headers of rejectedOrigins) {
    const response = await handlers.mapConfiguration(mapRequest(token, headers));
    assert.equal(response.status, 403);
    assertPrivate(response);
    assert.equal((await response.text()).includes(browserKey), false);
  }
  const rejectedBodies: Record<string, string>[] = [
    { 'content-length': '2' },
    { 'content-length': 'invalid' },
    { 'transfer-encoding': 'chunked' },
  ];
  for (const headers of rejectedBodies) {
    const response = await handlers.mapConfiguration(mapRequest(token, headers));
    assert.equal(response.status, 400);
    assertPrivate(response);
  }
  assert.equal(storageCalls, 0);
  const unavailable = await handlers.mapConfiguration(mapRequest(token));
  assert.equal(unavailable.status, 503);
  assertPrivate(unavailable);
  assert.equal((await unavailable.text()).includes(browserKey), false);
});

test('a committed real lead unlocks only its private allowlisted map configuration', async () => {
  const { handlers, cookie, leadId } = await captured();
  const record = (
    await database.query('SELECT property_result FROM storm_leads.leads WHERE id=$1', [leadId])
  ).rows[0];
  assert.equal(record.property_result, null);
  assert.equal((await database.query('SELECT id FROM storm_leads.outbox')).rows.length, 2);
  const response = await handlers.mapConfiguration(
    mapRequest(cookie, { 'sec-fetch-site': 'same-origin', 'content-length': '0' }),
  );
  assert.equal(response.status, 200);
  assertPrivate(response);
  assert.deepEqual(await response.json(), {
    ok: true,
    configuration: {
      provider: 'google',
      googleMapsApiKey: browserKey,
      measurementSwitchAllowed: false,
    },
  });
  const noOrigin = mapRequest(cookie, { 'sec-fetch-site': 'same-origin' });
  noOrigin.headers.delete('origin');
  assert.equal((await handlers.mapConfiguration(noOrigin)).status, 200);
  assert.equal((await database.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
});

test('forced open maps and missing Google configuration continue working after capture without returning a key', async () => {
  const { service, cookie } = await captured();
  for (const configuration of [
    { ...env, ROOF_MAP_PROVIDER: 'maplibre', GOOGLE_MAPS_LINKED_EDITOR_LICENSE_CONFIRMED: 'true' },
    { ...env, GOOGLE_MAPS_BROWSER_API_KEY: undefined, ROOF_MAP_PROVIDER: 'google' },
    { ...env, GOOGLE_MAPS_BROWSER_API_KEY: 'invalid', ROOF_MAP_PROVIDER: 'auto' },
  ]) {
    const handlers = createEstimatorHandlers({
      env: configuration,
      getService: async () => service,
    });
    const response = await handlers.mapConfiguration(mapRequest(cookie));
    assert.equal(response.status, 200);
    assertPrivate(response);
    assert.deepEqual(await response.json(), { ok: true, configuration: fallback });
  }
  const licensed = createEstimatorHandlers({
    env: { ...env, GOOGLE_MAPS_LINKED_EDITOR_LICENSE_CONFIRMED: 'true' },
    getService: async () => service,
  });
  assert.equal(
    (await (await licensed.mapConfiguration(mapRequest(cookie))).json()).configuration
      .measurementSwitchAllowed,
    true,
  );
});

test('unknown or expired real sessions cannot obtain Google configuration and are cleared privately', async () => {
  const { handlers, cookie, service, leadId } = await captured();
  for (const invalidCookie of [`${ESTIMATOR_COOKIE}=${'z'.repeat(43)}`, cookie]) {
    if (invalidCookie === cookie) time += ESTIMATOR_IDLE_MS + 1;
    const response = await handlers.mapConfiguration(mapRequest(invalidCookie));
    assert.equal(response.status, 401);
    assertPrivate(response);
    assert.match(response.headers.get('set-cookie')!, /Max-Age=0/);
    const body = await response.text();
    assert.equal(body.includes(browserKey), false);
    assert.equal(body.includes('configuration'), false);
  }
  assert.equal((await service.findLead(leadId))!.email, 'map-config@example.invalid');
});

test('map configuration enforces a shared 30-per-minute database limit across handler instances', async () => {
  const { service, cookie } = await captured();
  const options = { env, getService: async () => service, now: () => time };
  const first = createEstimatorHandlers(options);
  const second = createEstimatorHandlers(options);
  const ip = `192.0.2.${++client}`;
  for (let index = 0; index < 30; index++) {
    const handler = index % 2 ? first : second;
    assert.equal((await handler.mapConfiguration(mapRequest(cookie, {}, ip))).status, 200);
  }
  const limited = await second.mapConfiguration(mapRequest(cookie, {}, ip));
  assert.equal(limited.status, 429);
  assertPrivate(limited);
  assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal((await limited.text()).includes(browserKey), false);
  const stored = (
    await database.query('SELECT bucket,count FROM storm_leads.rate_limits WHERE count=31')
  ).rows;
  assert.equal(stored.length, 1);
  assert.equal(String(stored[0].bucket).includes(ip), false);
  time += 60_001;
  assert.equal((await first.mapConfiguration(mapRequest(cookie, {}, ip))).status, 200);
});
