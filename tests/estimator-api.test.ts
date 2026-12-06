import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createPGliteLeadDatabase, LeadStorageUnavailable } from '../src/lib/leads/database';
import {
  createEstimatorHandlers,
  createInternalLeadHandlers,
  ESTIMATOR_COOKIE,
} from '../src/lib/leads/http';
import { createLeadService, ESTIMATOR_IDLE_MS } from '../src/lib/leads/service';
import type { PropertyAddress, RoofProperty } from '../src/lib/estimator-contract';
import { footprintAreaSqFt } from '../src/lib/roof-estimate';

const address: PropertyAddress = {
  line1: '123 Test Street',
  city: 'Houston',
  state: 'TX',
  postalCode: '77001',
};
const env = {
  NODE_ENV: 'production',
  SITE_URL: 'https://roof.example',
  LEAD_ADMIN_TOKEN: 'test-admin-credential-'.repeat(3),
  LEAD_JOBS_TOKEN: 'test-jobs-credential-'.repeat(3),
};
let client = 0;
function request(
  action: string,
  body?: unknown,
  cookie?: string,
  origin = env.SITE_URL,
  method = 'POST',
) {
  const headers = new Headers({
    origin,
    'content-type': 'application/json',
    'x-forwarded-for': `198.51.100.${++client}`,
  });
  if (cookie) headers.set('cookie', cookie);
  return new Request(`${env.SITE_URL}/api/estimator/${action}`, {
    method,
    headers,
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
}
function contact(now = Date.now()) {
  return {
    name: 'Test Homeowner',
    email: 'homeowner@example.invalid',
    phone: '7135550111',
    address,
    consent: true,
    requestId: randomUUID(),
    website: '',
    startedAt: now - 5_000,
    attribution: { sourcePath: '/', utmSource: 'test' },
  };
}
const outline = [
  { latitude: 29.76, longitude: -95.36 },
  { latitude: 29.76, longitude: -95.35986 },
  { latitude: 29.76012, longitude: -95.35986 },
  { latitude: 29.76012, longitude: -95.36 },
  { latitude: 29.76, longitude: -95.36 },
];
const property: RoofProperty = {
  status: 'located',
  coordinates: outline[0],
  footprintSqFt: footprintAreaSqFt(outline),
  footprint: outline,
  roofAreaSqFt: null,
  pitchRise: null,
  confidence: 'medium',
  source: 'synthetic-test',
  sourceUrl: null,
  attribution: [],
  assumptions: ['Synthetic test data.'],
  message: 'Confirm the outline.',
  requiresConfirmation: true,
};
const pricing = JSON.stringify({
  approved: true,
  version: 'synthetic-test-only',
  currency: 'USD',
  materials: {
    'asphalt-shingles': { lowPerSqFt: 4, highPerSqFt: 6, wastePercent: 10 },
    'standing-seam-metal': { lowPerSqFt: 8, highPerSqFt: 12, wastePercent: 10 },
  },
});

test('measurement and estimate endpoints reject direct access before database or geographic work', async () => {
  let databaseCalls = 0;
  const handlers = createEstimatorHandlers({
    env,
    getService: async () => {
      databaseCalls++;
      throw new Error('must not initialize');
    },
  });
  for (const action of ['property', 'estimate', 'manual'] as const) {
    assert.equal((await handlers[action](request(action, {}))).status, 401);
  }
  const session = await handlers.session(
    request('session', undefined, undefined, env.SITE_URL, 'GET'),
  );
  assert.deepEqual(await session.json(), { ok: true, active: false });
  assert.equal(databaseCalls, 0);
});

test('invalid contact information, foreign origins, oversized bodies and unsupported media never save leads', async () => {
  let calls = 0;
  const handlers = createEstimatorHandlers({
    env,
    getService: async () => {
      calls++;
      throw new Error('must not initialize');
    },
  });
  const invalid = await handlers.leads(
    request('leads', { ...contact(), address: { ...address, postalCode: '' }, consent: false }),
  );
  assert.equal(invalid.status, 400);
  const invalidBody = await invalid.json();
  assert.ok(invalidBody.errors['address.postalCode']);
  assert.ok(invalidBody.errors.consent);
  assert.equal(
    (await handlers.leads(request('leads', contact(), undefined, 'https://other.example'))).status,
    403,
  );
  assert.equal(
    (await handlers.leads(request('leads', { ...contact(), website: 'spam' }))).status,
    400,
  );
  assert.equal(
    (await handlers.leads(request('leads', { ...contact(), startedAt: Date.now() }))).status,
    400,
  );
  assert.equal(
    (await handlers.leads(request('leads', { ...contact(), unwanted: 'field' }))).status,
    400,
  );
  const oversized = request('leads', { junk: 'x'.repeat(20_000) });
  assert.equal((await handlers.leads(oversized)).status, 413);
  const unsupported = new Request(`${env.SITE_URL}/api/estimator/leads`, {
    method: 'POST',
    headers: { origin: env.SITE_URL, 'content-type': 'text/plain' },
    body: '{}',
  });
  assert.equal((await handlers.leads(unsupported)).status, 415);
  assert.equal(calls, 0);
});

test('durable lead capture issues a private session, reuses the saved address and completes the same record', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let lookupCalls = 0;
    const scheduled: (() => Promise<void>)[] = [];
    const service = createLeadService({
      db,
      env: { ...env, ROOF_ESTIMATE_PRICING_JSON: pricing },
      locateProperty: async (savedAddress) => {
        lookupCalls++;
        assert.deepEqual(savedAddress, address);
        assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
        return property;
      },
    });
    const handlers = createEstimatorHandlers({
      env,
      getService: async () => service,
      schedule: (task) => scheduled.push(task),
    });
    const captured = await handlers.leads(request('leads', contact()));
    assert.equal(captured.status, 201);
    const body = await captured.json();
    assert.equal(body.estimation.stage, 'lead_saved');
    assert.equal(body.estimation.property, null);
    assert.equal(lookupCalls, 0);
    assert.equal(scheduled.length, 1);
    const setCookie = captured.headers.get('set-cookie')!;
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    assert.match(setCookie, /Secure/);
    assert.match(setCookie, /Path=\/api\/estimator/);
    assert.equal(body.token, undefined);
    const cookie = setCookie.split(';')[0];
    const resumed = await handlers.session(
      request('session', undefined, cookie, env.SITE_URL, 'GET'),
    );
    assert.equal((await resumed.json()).estimation.leadId, body.estimation.leadId);
    assert.equal(
      (await handlers.property(request('property', { address: 'a different address' }, cookie)))
        .status,
      400,
    );
    assert.equal(lookupCalls, 0);
    const located = await handlers.property(request('property', {}, cookie));
    assert.equal((await located.json()).estimation.stage, 'property_located');
    assert.equal(lookupCalls, 1);
    const estimate = await handlers.estimate(
      request(
        'estimate',
        { material: 'asphalt-shingles', pitchRise: 6, footprintConfirmed: true },
        cookie,
      ),
    );
    assert.equal(estimate.status, 200);
    const completed = await estimate.json();
    assert.equal(completed.estimation.stage, 'completed');
    assert.equal(completed.estimation.leadId, body.estimation.leadId);
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
    assert.equal((await service.findLead(body.estimation.leadId))?.estimatorStatus, 'completed');
    assert.equal(
      (await handlers.property(request('property', {}, `${ESTIMATOR_COOKIE}=${'a'.repeat(43)}`)))
        .status,
      401,
    );
    assert.equal(lookupCalls, 1);
  } finally {
    await db.close();
  }
});

test('contact details alone cannot grant an earlier estimator session; only exact submission replay can', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    const service = createLeadService({ db, env });
    const handlers = createEstimatorHandlers({ env, getService: async () => service });
    const value = contact();
    const first = await handlers.leads(request('leads', value));
    const firstBody = await first.json();
    const differentRequest = await handlers.leads(
      request('leads', { ...value, requestId: randomUUID() }),
    );
    assert.equal(differentRequest.status, 409);
    assert.equal(differentRequest.headers.get('set-cookie'), null);
    assert.equal((await differentRequest.json()).estimation, undefined);
    assert.equal(
      (await db.query('SELECT token_hash FROM storm_leads.estimator_sessions')).rows.length,
      1,
    );
    const replay = await handlers.leads(request('leads', value));
    assert.equal(replay.status, 201);
    assert.equal((await replay.json()).estimation.leadId, firstBody.estimation.leadId);
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
  } finally {
    await db.close();
  }
});

test('storage failure never issues a session or exposes measurements, and scheduler failure cannot undo acceptance', async () => {
  const failed = createEstimatorHandlers({
    env,
    getService: async () => {
      throw new LeadStorageUnavailable();
    },
  });
  const unavailable = await failed.leads(request('leads', contact()));
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get('set-cookie'), null);
  assert.equal((await unavailable.json()).ok, false);
  const db = await createPGliteLeadDatabase();
  try {
    const service = createLeadService({ db, env });
    const handlers = createEstimatorHandlers({
      env,
      getService: async () => service,
      schedule: () => {
        throw new Error('scheduler unavailable');
      },
    });
    const saved = await handlers.leads(request('leads', contact()));
    assert.equal(saved.status, 201);
    assert.ok(saved.headers.get('set-cookie'));
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
    assert.equal((await db.query('SELECT id FROM storm_leads.outbox')).rows.length, 2);
  } finally {
    await db.close();
  }
});

test('expired sessions close measurement access, while protected administration can retrieve retained leads', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let time = Date.now();
    const service = createLeadService({ db, env, now: () => time });
    const handlers = createEstimatorHandlers({
      env,
      getService: async () => service,
      now: () => time,
    });
    const saved = await handlers.leads(request('leads', contact(time)));
    const leadId = (await saved.json()).estimation.leadId;
    const cookie = saved.headers.get('set-cookie')!.split(';')[0];
    time += ESTIMATOR_IDLE_MS + 1;
    const session = await handlers.session(
      request('session', undefined, cookie, env.SITE_URL, 'GET'),
    );
    assert.deepEqual(await session.json(), { ok: true, active: false });
    assert.match(session.headers.get('set-cookie')!, /Max-Age=0/);
    assert.equal(
      (
        await handlers.estimate(
          request('estimate', { material: 'asphalt-shingles', footprintConfirmed: true }, cookie),
        )
      ).status,
      401,
    );
    const admin = createInternalLeadHandlers({ env, getService: async () => service });
    const url = `${env.SITE_URL}/api/internal/leads/manage?leadId=${leadId}`;
    assert.equal((await admin.manage(new Request(url))).status, 404);
    const authorized = await admin.manage(
      new Request(url, { headers: { authorization: `Bearer ${env.LEAD_ADMIN_TOKEN}` } }),
    );
    assert.equal(authorized.status, 200);
    const body = await authorized.json();
    assert.equal(body.lead.email, 'homeowner@example.invalid');
    assert.equal(body.lead.estimatorStatus, 'abandoned');
    assert.equal(body.lead.status, 'estimator_abandoned');
    const deniedJob = await admin.jobs(new Request(`${env.SITE_URL}/api/internal/leads/jobs`));
    assert.equal(deniedJob.status, 404);
    const job = await admin.jobs(
      new Request(`${env.SITE_URL}/api/internal/leads/jobs`, {
        headers: { authorization: `Bearer ${env.LEAD_JOBS_TOKEN}` },
      }),
    );
    assert.equal(job.status, 200);
    assert.equal((await job.json()).ok, true);
  } finally {
    await db.close();
  }
});

test('manual assessment updates an existing saved lead without forcing outline confirmation', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    const service = createLeadService({ db, env });
    const handlers = createEstimatorHandlers({ env, getService: async () => service });
    const saved = await handlers.leads(request('leads', contact()));
    const leadId = (await saved.json()).estimation.leadId;
    const cookie = saved.headers.get('set-cookie')!.split(';')[0];
    const manual = await handlers.manual(request('manual', {}, cookie));
    assert.equal(manual.status, 200);
    assert.equal((await manual.json()).estimation.stage, 'manual_assessment');
    assert.equal((await service.findLead(leadId))?.estimatorStatus, 'manual_assessment');
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
  } finally {
    await db.close();
  }
});
