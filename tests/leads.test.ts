import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { createPGliteLeadDatabase, getLeadDatabase } from '../src/lib/leads/database';
import {
  createLeadService,
  ESTIMATOR_ABSOLUTE_MS,
  ESTIMATOR_IDLE_MS,
  LeadServiceError,
} from '../src/lib/leads/service';
import { calculateEstimate, footprintAreaSqFt } from '../src/lib/roof-estimate';
import type { PropertyAddress, RoofProperty } from '../src/lib/estimator-contract';
import type { LeadInput } from '../src/lib/leads/types';

const address: PropertyAddress = {
  line1: '123 Test Street',
  city: 'Houston',
  state: 'TX',
  postalCode: '77001',
};
const input = (): LeadInput => ({
  name: 'Test Homeowner',
  email: 'homeowner@example.invalid',
  phone: '7135550111',
  address,
  service: 'roofing-estimate',
  source: 'instant_estimate',
  consent: true,
  requestId: randomUUID(),
  attribution: { sourcePath: '/contact', utmSource: 'test-campaign' },
});
const outline = [
  { latitude: 29.76, longitude: -95.36 },
  { latitude: 29.76, longitude: -95.35986 },
  { latitude: 29.76012, longitude: -95.35986 },
  { latitude: 29.76012, longitude: -95.36 },
  { latitude: 29.76, longitude: -95.36 },
];
const property: RoofProperty = {
  status: 'located',
  coordinates: { latitude: 29.76, longitude: -95.36 },
  footprintSqFt: footprintAreaSqFt(outline),
  footprint: outline,
  roofAreaSqFt: null,
  pitchRise: null,
  confidence: 'medium',
  source: 'test-fixture',
  sourceUrl: null,
  attribution: [],
  assumptions: ['A synthetic test outline, not a real customer property.'],
  message: 'Confirm the building outline.',
  requiresConfirmation: true,
};
const pricing = JSON.stringify({
  approved: true,
  version: 'synthetic-test-rates',
  currency: 'USD',
  materials: {
    'asphalt-shingles': { lowPerSqFt: 4, highPerSqFt: 6, wastePercent: 10 },
    'standing-seam-metal': { lowPerSqFt: 8, highPerSqFt: 12, wastePercent: 10 },
  },
});

test('lead creation atomically persists contact, consent, attribution and notification outbox before lookup', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let lookedUp = false;
    const service = createLeadService({
      db,
      env: { NODE_ENV: 'test' },
      locateProperty: async () => {
        lookedUp = true;
        return property;
      },
    });
    const saved = await service.createLead(input());
    assert.equal(saved.created, true);
    assert.equal(lookedUp, false);
    const record = await service.findLead(saved.leadId);
    assert.equal(record?.email, 'homeowner@example.invalid');
    assert.deepEqual(record?.addressParts, address);
    assert.equal(record?.consent, true);
    assert.equal(record?.attribution.utmSource, 'test-campaign');
    assert.equal(record?.property, null);
    const outbox = await db.query('SELECT channel,payload FROM storm_leads.outbox');
    assert.equal(outbox.rows.length, 2);
    assert.deepEqual(
      new Set(outbox.rows.map((row) => row.channel)),
      new Set(['crm', 'notification']),
    );
    assert.ok(
      outbox.rows.every(
        (row) => (row.payload as { event: string }).event === 'roofing.lead.created',
      ),
    );
  } finally {
    await db.close();
  }
});

test('concurrent duplicate requests and later retries reuse one lead and one pair of initial notifications', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let time = Date.now();
    const service = createLeadService({ db, env: { NODE_ENV: 'test' }, now: () => time });
    const first = input();
    const [a, b] = await Promise.all([service.createLead(first), service.createLead(first)]);
    assert.equal(a.leadId, b.leadId);
    assert.equal(Number(a.created) + Number(b.created), 1);
    const alias = { ...first, requestId: randomUUID() };
    const duplicate = await service.createLead(alias);
    assert.equal(duplicate.leadId, a.leadId);
    time += 30 * 60_000;
    assert.equal((await service.createLead(alias)).leadId, a.leadId);
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
    assert.equal((await db.query('SELECT id FROM storm_leads.outbox')).rows.length, 2);
    await assert.rejects(
      service.createLead({ ...first, email: 'other@example.invalid' }),
      (error: unknown) => error instanceof LeadServiceError && error.status === 409,
    );
  } finally {
    await db.close();
  }
});

test('outbox insert failure rolls the entire lead submission back', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    await db.exec(`CREATE FUNCTION storm_leads.reject_test_notification() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.channel='notification' THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER reject_test_notification BEFORE INSERT ON storm_leads.outbox
      FOR EACH ROW EXECUTE FUNCTION storm_leads.reject_test_notification();`);
    const service = createLeadService({ db, env: { NODE_ENV: 'test' } });
    await assert.rejects(service.createLead(input()));
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 0);
    assert.equal((await db.query('SELECT id FROM storm_leads.outbox')).rows.length, 0);
    assert.equal(
      (await db.query('SELECT submission_key FROM storm_leads.submission_keys')).rows.length,
      0,
    );
  } finally {
    await db.close();
  }
});

test('estimator sessions are opaque, resume the same lead, and update that lead through a completed estimate', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    const service = createLeadService({
      db,
      env: { NODE_ENV: 'test', ROOF_ESTIMATE_PRICING_JSON: pricing },
      locateProperty: async (savedAddress) => {
        assert.deepEqual(savedAddress, address);
        assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
        return property;
      },
    });
    const started = await service.startEstimator({ ...input(), address, requestId: randomUUID() });
    assert.match(started.token, /^[A-Za-z0-9_-]{43}$/);
    const stored = (await db.query('SELECT token_hash FROM storm_leads.estimator_sessions'))
      .rows[0];
    assert.notEqual(stored.token_hash, started.token);
    assert.match(String(stored.token_hash), /^[a-f0-9]{64}$/);
    assert.equal((await service.getSession(started.token))?.leadId, started.estimation.leadId);
    const located = await service.locateProperty(started.token);
    assert.equal(located.stage, 'property_located');
    const completed = await service.completeEstimate(started.token, {
      material: 'asphalt-shingles',
      pitchRise: 6,
      footprintConfirmed: true,
    });
    assert.equal(completed.stage, 'completed');
    assert.equal(completed.leadId, started.estimation.leadId);
    assert.equal(completed.estimate?.status, 'completed');
    assert.ok(completed.estimate?.priceLow);
    const lead = await service.findLead(completed.leadId);
    assert.equal(lead?.status, 'estimate_completed');
    assert.deepEqual(lead?.property?.coordinates, property.coordinates);
    assert.ok(lead?.completedAt);
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
    const count = (await db.query('SELECT id FROM storm_leads.outbox')).rows.length;
    await service.completeEstimate(started.token, {
      material: 'asphalt-shingles',
      pitchRise: 6,
      footprintConfirmed: true,
    });
    assert.equal((await db.query('SELECT id FROM storm_leads.outbox')).rows.length, count);
    const columns = (
      await db.query(
        'SELECT confirmed_building_footprint,estimated_roof_surface_sqft,roof_pitch,roofing_material,estimated_price_low FROM storm_leads.leads',
      )
    ).rows[0];
    assert.deepEqual(columns.confirmed_building_footprint, property.footprint);
    assert.equal(Number(columns.roof_pitch), 6);
    assert.equal(columns.roofing_material, 'asphalt-shingles');
    assert.ok(Number(columns.estimated_roof_surface_sqft) > 2000);
    assert.ok(Number(columns.estimated_price_low) > 0);
  } finally {
    await db.close();
  }
});

test('unavailable measurements and unapproved pricing retain the lead and offer a manual assessment', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let calls = 0;
    const service = createLeadService({
      db,
      env: { NODE_ENV: 'test' },
      locateProperty: async () => {
        calls++;
        throw new Error('upstream unavailable');
      },
    });
    const saved = await service.startEstimator({ ...input(), address, requestId: randomUUID() });
    const result = await service.locateProperty(saved.token);
    assert.equal(result.stage, 'manual_assessment');
    await service.locateProperty(saved.token);
    assert.equal(calls, 1);
    assert.ok(await service.findLead(saved.estimation.leadId));
    const noPricing = calculateEstimate(
      property,
      { material: 'asphalt-shingles', pitchRise: 6, footprintConfirmed: true },
      {},
    );
    assert.equal(noPricing.status, 'manual_assessment');
    assert.equal(noPricing.priceLow, null);
  } finally {
    await db.close();
  }
});

test('CRM and notification delivery failures keep leads and retry the same durable event IDs', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let time = Date.now();
    const keys: string[] = [];
    const env = {
      NODE_ENV: 'test',
      LEAD_WEBHOOK_URL: 'https://crm.example.invalid/leads',
      LEAD_NOTIFICATION_WEBHOOK_URL: 'https://notify.example.invalid/leads',
    };
    let fail = true;
    const service = createLeadService({
      db,
      env,
      now: () => time,
      fetchImpl: async (_url, options) => {
        keys.push(new Headers(options?.headers).get('Idempotency-Key')!);
        return new Response(fail ? 'private upstream details must not be persisted' : '', {
          status: fail ? 502 : 200,
        });
      },
    });
    const saved = await service.createLead(input());
    assert.deepEqual(await service.processOutbox(5), { delivered: 0, deferred: 0, failed: 2 });
    assert.ok(await service.findLead(saved.leadId));
    const pending = await db.query('SELECT last_error_code,delivered_at FROM storm_leads.outbox');
    assert.ok(
      pending.rows.every((row) => row.last_error_code === 'http_502' && row.delivered_at === null),
    );
    assert.equal((await service.processOutbox()).failed, 0);
    fail = false;
    time += 31_000;
    assert.deepEqual(await service.processOutbox(), { delivered: 2, deferred: 0, failed: 0 });
    assert.equal(new Set(keys).size, 2);
    assert.equal(keys.length, 4);
    const lead = await service.findLead(saved.leadId);
    assert.equal(lead?.crmSyncStatus, 'delivered');
    assert.equal(lead?.notificationStatus, 'delivered');
  } finally {
    await db.close();
  }
});

test('missing integration configuration defers notifications without losing or falsely delivering leads', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    const service = createLeadService({
      db,
      env: { NODE_ENV: 'test' },
      fetchImpl: async () => {
        throw new Error('must not send');
      },
    });
    const saved = await service.createLead(input());
    assert.deepEqual(await service.processOutbox(), { delivered: 0, deferred: 2, failed: 0 });
    assert.equal(
      (await service.findLead(saved.leadId))?.notificationStatus,
      'awaiting_configuration',
    );
    assert.ok(
      (await db.query('SELECT delivered_at FROM storm_leads.outbox')).rows.every(
        (row) => row.delivered_at === null,
      ),
    );
  } finally {
    await db.close();
  }
});

test('abandonment follows inactivity and never a page exit; other valid sessions and completed leads are preserved', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let time = Date.now();
    const service = createLeadService({ db, env: { NODE_ENV: 'test' }, now: () => time });
    const value = { ...input(), address, requestId: randomUUID() };
    const a = await service.startEstimator(value);
    time += 10 * 60_000;
    const b = await service.startEstimator(value);
    time += 21 * 60_000;
    assert.equal(await service.expireSessions(), 0);
    assert.equal(await service.getSession(a.token), null);
    assert.equal((await service.findLead(a.estimation.leadId))?.status, 'estimator_started');
    time += 10 * 60_000;
    assert.equal(await service.expireSessions(), 1);
    assert.equal(await service.getSession(b.token), null);
    const lead = await service.findLead(a.estimation.leadId);
    assert.equal(lead?.status, 'estimator_abandoned');
    assert.equal(lead?.estimatorStatus, 'abandoned');
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
  } finally {
    await db.close();
  }
});

test('session idle extension cannot bypass the absolute expiry', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let time = Date.now();
    const beginning = time;
    const service = createLeadService({ db, env: { NODE_ENV: 'test' }, now: () => time });
    const saved = await service.startEstimator({ ...input(), address, requestId: randomUUID() });
    for (
      time += ESTIMATOR_IDLE_MS - 1000;
      time < beginning + ESTIMATOR_ABSOLUTE_MS;
      time += ESTIMATOR_IDLE_MS - 1000
    )
      assert.ok(await service.getSession(saved.token));
    time = beginning + ESTIMATOR_ABSOLUTE_MS + 1;
    assert.equal(await service.getSession(saved.token), null);
  } finally {
    await db.close();
  }
});

test('shared SQL rate limits survive service instances and do not store raw client addresses', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let time = Date.now();
    const a = createLeadService({ db, env: { NODE_ENV: 'test' }, now: () => time });
    const b = createLeadService({ db, env: { NODE_ENV: 'test' }, now: () => time });
    for (let count = 0; count < 5; count++)
      assert.equal((await a.consumeRateLimit('198.51.100.42', 'test')).allowed, true);
    const result = await b.consumeRateLimit('198.51.100.42', 'test');
    assert.equal(result.allowed, false);
    assert.equal(result.retryAfter, 900);
    const bucket = (await db.query('SELECT bucket FROM storm_leads.rate_limits')).rows[0].bucket;
    assert.match(String(bucket), /^[a-f\d]{64}$/);
    time += 15 * 60_000 + 1;
    assert.equal((await b.consumeRateLimit('198.51.100.42', 'test')).allowed, true);
  } finally {
    await db.close();
  }
});

test('persistent local Postgres survives reopening and production cannot select the local fallback', async () => {
  await mkdir(path.join(process.cwd(), '.local'), { recursive: true, mode: 0o700 });
  const directory = await mkdtemp(path.join(process.cwd(), '.local/leads-test-'));
  let id = '';
  try {
    const first = await createPGliteLeadDatabase(directory);
    id = (await createLeadService({ db: first, env: { NODE_ENV: 'test' } }).createLead(input()))
      .leadId;
    await first.close();
    const second = await createPGliteLeadDatabase(directory);
    try {
      assert.ok(await createLeadService({ db: second, env: { NODE_ENV: 'test' } }).findLead(id));
    } finally {
      await second.close();
    }
    await assert.rejects(getLeadDatabase({ NODE_ENV: 'production', LEAD_STORAGE_MODE: 'local' }));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('lead tables are protected by RLS and an unrelated database role cannot read customer information', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    await createLeadService({ db, env: { NODE_ENV: 'test' } }).createLead(input());
    const tables =
      await db.query(`SELECT relname,relrowsecurity FROM pg_class JOIN pg_namespace ON pg_namespace.oid=relnamespace
      WHERE nspname='storm_leads' AND relkind='r' AND relname <> 'schema_versions'`);
    assert.ok(tables.rows.length >= 6);
    assert.ok(tables.rows.every((row) => row.relrowsecurity === true));
    await db.exec('CREATE ROLE unrelated_visitor NOLOGIN; SET ROLE unrelated_visitor;');
    await assert.rejects(db.query('SELECT name,email FROM storm_leads.leads'));
    await db.exec('RESET ROLE;');
  } finally {
    await db.close();
  }
});

test('CRM delivery preserves each lead channel order across failures and publishes monotonic versions', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let time = Date.now();
    let fail = true;
    const delivered: { event: string; sequence: string }[] = [];
    const service = createLeadService({
      db,
      env: { NODE_ENV: 'test', LEAD_WEBHOOK_URL: 'https://crm.example.invalid/leads' },
      now: () => time,
      fetchImpl: async (_url, options) => {
        const payload = JSON.parse(String(options?.body));
        if (!fail) delivered.push({ event: payload.event, sequence: payload.sequence });
        return new Response('', { status: fail ? 503 : 200 });
      },
    });
    const saved = await service.createLead(input());
    await service.setLeadStatus(saved.leadId, 'contacted');
    await service.processOutbox(20);
    assert.equal(delivered.length, 0);
    fail = false;
    await service.processOutbox(20);
    assert.equal(delivered.length, 0);
    time += 31_000;
    await Promise.all([service.processOutbox(20), service.processOutbox(20)]);
    assert.deepEqual(
      delivered.map((event) => event.event),
      ['roofing.lead.created', 'roofing.lead.status_changed'],
    );
    assert.ok(BigInt(delivered[1].sequence) > BigInt(delivered[0].sequence));
    assert.equal((await service.findLead(saved.leadId))?.crmSyncStatus, 'delivered');
  } finally {
    await db.close();
  }
});

test('a real A-to-B-to-A selection change creates fresh ordered completion events without duplicate leads', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    const service = createLeadService({
      db,
      env: { NODE_ENV: 'test', ROOF_ESTIMATE_PRICING_JSON: pricing },
      locateProperty: async () => property,
    });
    const saved = await service.startEstimator({ ...input(), address, requestId: randomUUID() });
    await service.locateProperty(saved.token);
    for (const material of ['asphalt-shingles', 'standing-seam-metal', 'asphalt-shingles'] as const)
      await service.completeEstimate(saved.token, {
        material,
        pitchRise: 6,
        footprintConfirmed: true,
      });
    const events = await db.query(
      `SELECT payload,event_sequence FROM storm_leads.outbox WHERE channel='crm' AND event_name='roofing.estimate.completed' ORDER BY event_sequence`,
    );
    assert.equal(events.rows.length, 3);
    const materials = events.rows.map(
      (row) => (row.payload as { lead: { estimate: { material: string } } }).lead.estimate.material,
    );
    assert.deepEqual(materials, ['asphalt-shingles', 'standing-seam-metal', 'asphalt-shingles']);
    await service.requestManualAssessment(saved.token);
    await service.completeEstimate(saved.token, {
      material: 'asphalt-shingles',
      pitchRise: 6,
      footprintConfirmed: true,
    });
    await service.requestManualAssessment(saved.token);
    const manual = await db.query(
      `SELECT id FROM storm_leads.outbox WHERE channel='notification' AND event_name='roofing.assessment.requested'`,
    );
    assert.equal(manual.rows.length, 2);
    assert.equal((await db.query('SELECT id FROM storm_leads.leads')).rows.length, 1);
  } finally {
    await db.close();
  }
});

test('expired estimators are abandoned independently of advanced sales status and exact retries can resume', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    let time = Date.now();
    const service = createLeadService({ db, env: { NODE_ENV: 'test' }, now: () => time });
    const value = { ...input(), address, requestId: randomUUID() };
    const saved = await service.startEstimator(value);
    await service.setLeadStatus(saved.estimation.leadId, 'contacted');
    time += ESTIMATOR_IDLE_MS + 1;
    assert.equal(await service.expireSessions(), 1);
    const abandoned = await service.findLead(saved.estimation.leadId);
    assert.equal(abandoned?.status, 'contacted');
    assert.equal(abandoned?.estimatorStatus, 'abandoned');
    assert.equal(abandoned?.crmSyncStatus, 'pending');
    const resumed = await service.startEstimator(value);
    assert.equal(resumed.estimation.leadId, saved.estimation.leadId);
    assert.equal((await service.findLead(saved.estimation.leadId))?.estimatorStatus, 'in_progress');
    assert.equal((await service.findLead(saved.estimation.leadId))?.status, 'contacted');
  } finally {
    await db.close();
  }
});
