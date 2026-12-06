import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  createPGliteLeadDatabase,
  createPostgresLeadDatabase,
  leadJsonCodec,
} from '../src/lib/leads/database';
import { normalizeOutboxPayload } from '../src/lib/leads/outbox';
import { createLeadService } from '../src/lib/leads/service';

type InstalledCodecs = {
  Types(options: object): {
    serializer(oid: number): (value: unknown) => string;
    parser(oid: number): (value: string) => unknown;
  };
};

async function installedCodecs() {
  const require = createRequire(path.join(process.cwd(), 'package.json'));
  const source = pathToFileURL(
    path.join(path.dirname(require.resolve('postgres')), 'types.js'),
  ).href;
  return (await import(source)) as InstalledCodecs;
}

test('installed Postgres JSON/JSONB codecs preserve wire-text parameters and match real local Postgres', async () => {
  const { Types } = await installedCodecs();
  const codecs = Types({ infer: false, types: { leadJson: leadJsonCodec } });
  const defaults = Types({ infer: false });
  const db = await createPGliteLeadDatabase();
  try {
    const values: unknown[] = [
      { probe: true, nested: { note: 'A normal text value.' } },
      [{ latitude: 29.7, longitude: -95.3 }],
      null,
      'a JSON string literal',
    ];
    for (const value of values) {
      const wire = JSON.stringify(value);
      const local = await db.query<{ value: unknown }>('SELECT $1::jsonb AS value', [wire]);
      for (const oid of [114, 3802]) {
        assert.equal(codecs.serializer(oid)(wire), wire);
        assert.deepEqual(codecs.parser(oid)(codecs.serializer(oid)(wire)), local.rows[0].value);
        if (typeof value !== 'string')
          assert.deepEqual(codecs.parser(oid)(codecs.serializer(oid)(value)), value);
      }
    }
    const ordinaryText = '{"this":"must remain ordinary text"}';
    assert.equal(codecs.serializer(25)(ordinaryText), ordinaryText);
    assert.equal(codecs.parser(25)(ordinaryText), ordinaryText);
    assert.equal(
      typeof defaults.parser(3802)(defaults.serializer(3802)(JSON.stringify({ probe: true }))),
      'string',
    );
    assert.throws(() => leadJsonCodec.serialize(undefined));
  } finally {
    await db.close();
  }
});

test('historical serialized outbox payloads deliver objects while malformed or scalar payloads stay held', async () => {
  const envelope = {
    event: 'roofing.lead.created',
    sequence: '1',
    lead: { name: 'Synthetic Test' },
  };
  assert.deepEqual(normalizeOutboxPayload(envelope), envelope);
  assert.deepEqual(normalizeOutboxPayload(JSON.stringify(envelope)), envelope);
  for (const value of [
    'not JSON',
    JSON.stringify('a scalar'),
    JSON.stringify(null),
    JSON.stringify([]),
    JSON.stringify(JSON.stringify(envelope)),
    null,
    [],
  ])
    assert.throws(() => normalizeOutboxPayload(value));

  const db = await createPGliteLeadDatabase();
  try {
    const sent: unknown[] = [];
    const service = createLeadService({
      db,
      env: { NODE_ENV: 'test', LEAD_WEBHOOK_URL: 'https://crm.example.invalid/leads' },
      fetchImpl: async (_url, options) => {
        sent.push(JSON.parse(String(options?.body)));
        return new Response('', { status: 200 });
      },
    });
    const receipt = await service.createLead({
      name: 'Synthetic Test',
      email: 'json-test@example.invalid',
      phone: '7135550123',
      address: '123 Test Street, Houston, TX 77001',
      service: 'unsure',
      source: 'website_inquiry',
      consent: true,
      requestId: randomUUID(),
    });
    await db.query(
      `UPDATE storm_leads.outbox SET payload=to_jsonb(payload::text) WHERE channel='crm' AND lead_id=$1`,
      [receipt.leadId],
    );
    assert.equal((await service.processOutbox()).delivered, 1);
    assert.equal(typeof sent[0], 'object');
    assert.equal((sent[0] as { leadId: string }).leadId, receipt.leadId);
    await db.query(
      `UPDATE storm_leads.outbox SET payload='"malformed JSON"'::jsonb,
        delivered_at=NULL,available_at=$2 WHERE channel='crm' AND lead_id=$1`,
      [receipt.leadId, new Date().toISOString()],
    );
    assert.equal((await service.processOutbox()).failed, 1);
    assert.equal(sent.length, 1);
    const held = (
      await db.query(
        `SELECT delivered_at,last_error_code FROM storm_leads.outbox WHERE channel='crm' AND lead_id=$1`,
        [receipt.leadId],
      )
    ).rows[0];
    assert.equal(held.delivered_at, null);
    assert.equal(held.last_error_code, 'invalid_payload');
  } finally {
    await db.close();
  }
});

test(
  'restricted hosted Postgres wire protocol matches local JSON and keeps ordinary text unchanged',
  { skip: !process.env.LEAD_POSTGRES_PROBE_FILE },
  async () => {
    const credentials = JSON.parse(
      await readFile(process.env.LEAD_POSTGRES_PROBE_FILE!, 'utf8'),
    ) as { url: string; ca: string };
    const { default: postgres } = await import('postgres');
    const before = postgres(credentials.url, {
      max: 1,
      prepare: false,
      ssl: { ca: credentials.ca, rejectUnauthorized: true },
      connect_timeout: 8,
      query_timeout: 10_000,
      onnotice: () => {},
    });
    const after = await createPostgresLeadDatabase(credentials.url, credentials.ca);
    try {
      const wire = JSON.stringify({ probe: true, nested: { message: 'Synthetic probe.' } });
      const legacy = await before.unsafe('SELECT jsonb_typeof($1::jsonb) AS kind', [wire]);
      assert.equal(legacy[0].kind, 'string');
      for (const value of [JSON.parse(wire), [{ probe: true }], null, 'a JSON string literal']) {
        const encoded = JSON.stringify(value);
        const fixed = await after.query<{ value: unknown }>('SELECT $1::jsonb AS value', [encoded]);
        assert.deepEqual(fixed.rows[0].value, value);
      }
      const fixed = await after.query<{ kind: string; probe: string }>(
        `SELECT jsonb_typeof($1::jsonb) AS kind,$1::jsonb->>'probe' AS probe`,
        [wire],
      );
      assert.equal(fixed.rows[0].kind, 'object');
      assert.equal(fixed.rows[0].probe, 'true');
      const text = await after.query<{ value: string }>('SELECT $1::text AS value', [wire]);
      assert.equal(text.rows[0].value, wire);
    } finally {
      await before.end({ timeout: 5 });
      await after.close();
    }
  },
);

test('JSONB data repair is single-level, type-checked, idempotent and preserves null/scalar/malformed values', async () => {
  const db = await createPGliteLeadDatabase();
  try {
    const service = createLeadService({ db, env: { NODE_ENV: 'test' } });
    const receipt = await service.createLead({
      name: 'Synthetic Repair',
      email: 'repair-test@example.invalid',
      phone: '7135550123',
      address: { line1: '123 Test Street', city: 'Houston', state: 'TX', postalCode: '77001' },
      service: 'unsure',
      source: 'website_inquiry',
      consent: true,
      requestId: randomUUID(),
    });
    await db.query(
      `UPDATE storm_leads.leads SET address_parts=to_jsonb(address_parts::text), attribution=to_jsonb(attribution::text),
      property_result=to_jsonb($1::text), confirmed_building_footprint=to_jsonb($2::text),
      property_coordinates=to_jsonb('null'::text), estimate_result=to_jsonb('"literal value"'::text) WHERE id=$3`,
      [
        JSON.stringify({ status: 'manual_assessment', message: 'Synthetic property data.' }),
        JSON.stringify([{ latitude: 29.7, longitude: -95.3 }]),
        receipt.leadId,
      ],
    );
    await db.exec(`UPDATE storm_leads.events SET details=to_jsonb('malformed JSON'::text);
      UPDATE storm_leads.outbox SET payload=to_jsonb(payload::text);`);
    const repair = await readFile(path.join(process.cwd(), 'db/002_jsonb_encoding.sql'), 'utf8');
    await db.exec(repair);
    const record = (
      await db.query(
        'SELECT address_parts,attribution,property_result,confirmed_building_footprint,property_coordinates,estimate_result FROM storm_leads.leads WHERE id=$1',
        [receipt.leadId],
      )
    ).rows[0];
    assert.equal(typeof record.address_parts, 'object');
    assert.equal(typeof record.attribution, 'object');
    assert.equal(typeof record.property_result, 'object');
    assert.ok(Array.isArray(record.confirmed_building_footprint));
    assert.equal(record.property_coordinates, 'null');
    assert.equal(record.estimate_result, '"literal value"');
    assert.equal(
      (await db.query('SELECT details FROM storm_leads.events')).rows[0].details,
      'malformed JSON',
    );
    assert.ok(
      (await db.query('SELECT payload FROM storm_leads.outbox')).rows.every(
        (row) => typeof row.payload === 'object',
      ),
    );
    await db.exec(repair);
    assert.deepEqual(
      (
        await db.query(
          'SELECT address_parts,attribution,property_result,confirmed_building_footprint,property_coordinates,estimate_result FROM storm_leads.leads WHERE id=$1',
          [receipt.leadId],
        )
      ).rows[0],
      record,
    );
  } finally {
    await db.close();
  }
});
