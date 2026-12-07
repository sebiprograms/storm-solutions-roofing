import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { createInquiryHandler, createRateLimiter } from '../src/lib/inquiries';
import { createPGliteLeadDatabase, type LeadDatabase } from '../src/lib/leads/database';
import { createLeadService } from '../src/lib/leads/service';

const time = 1_800_000_000_000;
const origin = 'https://storm.example';
const propertyAddress = '123 Example Street, Unit 2, Houston, TX 77001';
const valid = {
  name: 'Test Homeowner',
  phone: '(713) 555-0123',
  email: 'HOMEOWNER@example.test',
  service: 'standing-seam-metal-roofing',
  address: `  ${propertyAddress}  `,
  details: 'A metal roof assessment.',
  consent: true,
  website: '',
  startedAt: time - 10_000,
  requestId: '11111111-1111-4111-8111-111111111111',
};
const env = {
  NODE_ENV: 'production',
  SITE_URL: origin,
  LEAD_WEBHOOK_URL: 'https://inbox.example/roofing',
  LEAD_WEBHOOK_TOKEN: 'test-only-webhook',
  LEAD_RATE_LIMIT_SECRET: 'test-only-inquiry-rate-key-not-production',
};
let database: LeadDatabase;
before(async () => {
  database = await createPGliteLeadDatabase();
});
after(async () => {
  await database?.close();
});
beforeEach(async () => {
  await database.exec(
    'TRUNCATE storm_leads.events, storm_leads.outbox, storm_leads.estimator_sessions, storm_leads.leads, storm_leads.rate_limits CASCADE',
  );
});
const request = (body: unknown = valid, headers: Record<string, string> = {}) =>
  new Request(`${origin}/api/inquiries`, {
    method: 'POST',
    headers: {
      origin,
      'content-type': 'application/json',
      'x-forwarded-for': '192.0.2.1',
      ...headers,
    },
    body: JSON.stringify(body),
  });
const createService = (
  fetchImpl: typeof fetch = async () => {
    throw new Error('offline');
  },
) => createLeadService({ db: { ...database, localOnly: false }, env, now: () => time, fetchImpl });
const handler = (options: Partial<Parameters<typeof createInquiryHandler>[0]> = {}) => {
  const service = createService();
  return createInquiryHandler({
    env,
    now: () => time,
    getService: async () => service,
    ...options,
  });
};
async function savedCount() {
  const result = await database.query<{ count: number }>(
    'SELECT count(*)::integer AS count FROM storm_leads.leads',
  );
  return result.rows[0].count;
}

test('acknowledges an inquiry only after its durable lead and delivery jobs exist', async () => {
  let observedSave = false;
  const submit = handler({
    onSaved: () => {
      observedSave = true;
    },
  });
  const response = await submit(request());
  assert.equal(response.status, 202);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const result = await response.json();
  assert.equal(result.ok, true);
  assert.match(result.message, /not an appointment confirmation/);
  assert.match(result.leadId, /^[a-f\d-]{36}$/);
  const lead = (await createService().listLeads()).leads[0];
  assert.equal(lead.id, result.leadId);
  assert.equal(lead.email, 'homeowner@example.test');
  assert.equal(lead.address, propertyAddress);
  assert.equal(lead.source, 'website_inquiry');
  assert.equal(lead.consent, true);
  assert.equal(lead.submittedAt, new Date(time).toISOString());
  assert.equal(lead.notes, valid.details);
  assert.equal(lead.estimatorStatus, 'not_started');
  assert.equal(observedSave, true);
  const jobs = await database.query('SELECT channel FROM storm_leads.outbox');
  assert.deepEqual(jobs.rows.map((row) => row.channel).sort(), ['crm', 'notification']);
});

test('CRM rejection and notification setup do not discard an acknowledged inquiry', async () => {
  let calls = 0;
  const service = createService(async (_url, options) => {
    calls++;
    const headers = new Headers(options?.headers);
    assert.equal(headers.get('authorization'), 'Bearer test-only-webhook');
    assert.ok(headers.get('idempotency-key'));
    assert.equal(options?.redirect, 'error');
    return new Response('private diagnostic', { status: 500 });
  });
  const response = await handler({ getService: async () => service })(request());
  assert.equal(response.status, 202);
  await service.processOutbox();
  assert.equal(calls, 1);
  assert.equal(await savedCount(), 1);
  const lead = (await service.listLeads()).leads[0];
  assert.equal(lead.crmSyncStatus, 'retrying');
  assert.equal(lead.notificationStatus, 'awaiting_configuration');
  const jobs = await database.query('SELECT delivered_at,last_error_code FROM storm_leads.outbox');
  assert.ok(jobs.rows.every((row) => row.delivered_at === null));
  assert.doesNotMatch(JSON.stringify(jobs.rows), /private diagnostic/);
});

test('retries reuse the original lead and conflicting reuse of a submission key is rejected', async () => {
  const submit = handler();
  const first = await (await submit(request())).json();
  const repeated = await (await submit(request())).json();
  assert.equal(first.leadId, repeated.leadId);
  assert.equal(await savedCount(), 1);
  const changed = await submit(
    request({ ...valid, address: '456 Another Street, Houston, TX 77002' }),
  );
  assert.equal(changed.status, 409);
  assert.equal(await savedCount(), 1);
});

test('all property inquiry categories use the same persistent lead service', async () => {
  for (const service of ['residential-roofing', 'multi-family-roofing', 'commercial-roofing']) {
    const response = await handler()(request({ ...valid, service, requestId: randomUUID() }));
    assert.equal(response.status, 202);
  }
  const leads = (await createService().listLeads()).leads;
  assert.deepEqual(leads.map((lead) => lead.service).sort(), [
    'commercial-roofing',
    'multi-family-roofing',
    'residential-roofing',
  ]);
});

test('invalid fields, missing consent and unknown keys never create a lead', async () => {
  const response = await handler()(
    request({
      ...valid,
      name: 'x',
      email: 'private-bad-email',
      phone: 'private-bad-phone',
      address: ' ',
      service: 'invented-service',
      consent: false,
    }),
  );
  assert.equal(response.status, 400);
  const result = await response.json();
  for (const field of ['name', 'email', 'phone', 'address', 'service', 'consent'])
    assert.equal(typeof result.errors[field], 'string');
  assert.doesNotMatch(JSON.stringify(result), /private-bad|invented-service/);
  for (const extra of [
    { admin: true },
    { zip: '77001' },
    { attribution: { email: 'private@example.test' } },
  ])
    assert.equal((await handler()(request({ ...valid, ...extra }))).status, 400);
  assert.equal(await savedCount(), 0);
});

test('invalid property addresses never reach storage', async () => {
  for (const address of [undefined, ' ', '1234', 'private-address-'.repeat(21)]) {
    const response = await handler()(request({ ...valid, address }));
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).errors.address, 'string');
  }
  assert.equal(await savedCount(), 0);
});

test('only allowlisted campaign attribution is saved with the lead', async () => {
  const response = await handler()(
    request({
      ...valid,
      attribution: { sourcePath: '/services', utmSource: 'search', gclid: 'opaque-test-click' },
    }),
  );
  assert.equal(response.status, 202);
  const lead = (await createService().listLeads()).leads[0];
  assert.deepEqual(lead.attribution, {
    sourcePath: '/services',
    utmSource: 'search',
    gclid: 'opaque-test-click',
  });
});

test('rejects missing, null and foreign origins before saving', async () => {
  for (const value of ['null', 'https://attacker.example'])
    assert.equal((await handler()(request(valid, { origin: value }))).status, 403);
  const incoming = request();
  incoming.headers.delete('origin');
  assert.equal((await handler()(incoming)).status, 403);
  assert.equal(await savedCount(), 0);
});

test('configured public origin supports an internal reverse proxy', async () => {
  const incoming = new Request('http://internal:3000/api/inquiries', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(valid),
  });
  assert.equal((await handler()(incoming)).status, 202);
});

test('malformed JSON, unsupported media and oversized streaming bodies never save', async () => {
  const malformed = new Request(`${origin}/api/inquiries`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: '{',
  });
  assert.equal((await handler()(malformed)).status, 400);
  assert.equal((await handler()(request(valid, { 'content-type': 'text/plain' }))).status, 415);
  assert.equal((await handler()(request(valid, { 'content-length': '17000' }))).status, 413);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('x'.repeat(17000)));
      controller.close();
    },
  });
  const incoming = new Request(`${origin}/api/inquiries`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: stream,
    duplex: 'half',
  } as RequestInit & { duplex: 'half' });
  assert.equal((await handler()(incoming)).status, 413);
  assert.equal(await savedCount(), 0);
});

test('honeypot and implausible timing are rejected before lead creation', async () => {
  for (const body of [
    { ...valid, website: 'spam' },
    { ...valid, startedAt: time - 100 },
    { ...valid, startedAt: time + 100000 },
    { ...valid, startedAt: time - 86400001 },
  ])
    assert.equal((await handler()(request(body))).status, 400);
  assert.equal(await savedCount(), 0);
});

test('unavailable storage never returns success or exposes diagnostics', async () => {
  const response = await handler({
    getService: async () => {
      throw new Error('private database password diagnostic');
    },
  })(request());
  assert.equal(response.status, 503);
  assert.doesNotMatch(JSON.stringify(await response.json()), /private|password|diagnostic/);
});

test('a deferred-notification scheduling failure cannot erase a saved lead', async () => {
  const response = await handler({
    onSaved: () => {
      throw new Error('scheduler unavailable');
    },
  })(request());
  assert.equal(response.status, 202);
  assert.equal(await savedCount(), 1);
});

test('production refuses local storage even when a local flag is supplied', async () => {
  const submit = createInquiryHandler({
    env: { NODE_ENV: 'production', SITE_URL: origin, LEAD_STORAGE_MODE: 'local' },
    now: () => time,
  });
  assert.equal((await submit(request())).status, 503);
});

test('shared database rate limits survive separate handler instances', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await handler()(request())).status, 202);
  const blocked = await handler()(request());
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '900');
  assert.equal((await handler()(request(valid, { 'x-forwarded-for': '192.0.2.2' }))).status, 202);
});

test('local prefilter has a bounded rate map and expires without evicting live limits', () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 1000, maxEntries: 1 });
  assert.equal(limiter('first', time).allowed, true);
  assert.equal(limiter('second', time).allowed, false);
  assert.equal(limiter('first', time).allowed, false);
  assert.equal(limiter('second', time + 1000).allowed, true);
});

test('development permits equivalent loopback origins but not other ports or production origins', async () => {
  const incoming = (incomingOrigin = 'http://127.0.0.1:3000') =>
    new Request('http://localhost:3000/api/inquiries', {
      method: 'POST',
      headers: { origin: incomingOrigin, 'content-type': 'application/json' },
      body: JSON.stringify(valid),
    });
  const development = handler({ env: { NODE_ENV: 'development' } });
  assert.equal((await development(incoming())).status, 202);
  assert.equal((await handler({ env: { NODE_ENV: 'production' } })(incoming())).status, 403);
  assert.equal(
    (
      await handler({ env: { NODE_ENV: 'development', SITE_URL: 'http://localhost:3000' } })(
        incoming(),
      )
    ).status,
    403,
  );
  assert.equal((await development(incoming('http://127.0.0.1:4000'))).status, 403);
  assert.equal((await development(incoming('https://attacker.example'))).status, 403);
});
