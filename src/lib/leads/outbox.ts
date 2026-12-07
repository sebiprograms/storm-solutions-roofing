import { randomUUID } from 'node:crypto';
import type { LeadDatabase } from './database';
import type { LeadEnvironment, LeadRecord } from './types';

export type OutboxResult = { delivered: number; deferred: number; failed: number };

class InvalidOutboxPayload extends Error {}

export function normalizeOutboxPayload(value: unknown): Record<string, unknown> {
  let payload = value;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      throw new InvalidOutboxPayload('The stored event is not valid JSON.');
    }
  }
  if (
    payload === null ||
    typeof payload !== 'object' ||
    (Object.getPrototypeOf(payload) !== Object.prototype && Object.getPrototypeOf(payload) !== null)
  )
    throw new InvalidOutboxPayload('The stored event must be an object.');
  return payload as Record<string, unknown>;
}

type OutboxRow = Record<string, unknown> & {
  id: string;
  lead_id: string;
  channel: 'crm' | 'notification';
  event_name: string;
  payload: unknown;
  attempts: number;
  lease_token: string;
};

function destination(env: LeadEnvironment, channel: OutboxRow['channel']) {
  const url = channel === 'crm' ? env.LEAD_WEBHOOK_URL : env.LEAD_NOTIFICATION_WEBHOOK_URL;
  const token = channel === 'crm' ? env.LEAD_WEBHOOK_TOKEN : env.LEAD_NOTIFICATION_WEBHOOK_TOKEN;
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash)
      return null;
    return { url: parsed.href, token };
  } catch {
    return null;
  }
}

export async function enqueueLeadEvent(
  database: LeadDatabase,
  record: LeadRecord,
  eventName: string,
  occurredAt: string,
  revision = randomUUID(),
  channels: ('crm' | 'notification')[] = ['crm', 'notification'],
) {
  const eventId = randomUUID();
  const event = await database.query<{ event_sequence: string }>(
    'INSERT INTO storm_leads.events(id,lead_id,event_name,occurred_at) VALUES($1,$2,$3,$4) RETURNING event_sequence',
    [eventId, record.id, eventName, occurredAt],
  );
  const sequence = String(event.rows[0].event_sequence);
  for (const channel of channels) {
    const id = randomUUID();
    await database.query(
      `INSERT INTO storm_leads.outbox
       (id,lead_id,channel,event_name,event_key,event_sequence,payload,available_at,created_at)
       VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$8) ON CONFLICT(event_key) DO NOTHING`,
      [
        id,
        record.id,
        channel,
        eventName,
        `${record.id}:${eventName}:${revision}:${channel}`,
        sequence,
        JSON.stringify({
          event: eventName,
          eventId: id,
          leadId: record.id,
          sequence,
          channel,
          occurredAt,
          lead: record,
        }),
        occurredAt,
      ],
    );
  }
}

export async function dispatchLeadOutbox({
  database,
  env,
  fetchImpl = fetch,
  now = Date.now,
  limit = 5,
}: {
  database: LeadDatabase;
  env: LeadEnvironment;
  fetchImpl?: typeof fetch;
  now?: () => number;
  limit?: number;
}): Promise<OutboxResult> {
  const result: OutboxResult = { delivered: 0, deferred: 0, failed: 0 };
  for (let index = 0; index < Math.max(1, Math.min(20, limit)); index++) {
    const time = now();
    const iso = new Date(time).toISOString();
    const lease = randomUUID();
    const row = await database.transaction(async (transaction) => {
      const claimed = await transaction.query<OutboxRow>(
        `UPDATE storm_leads.outbox SET lease_token=$1,lease_until=$2
         WHERE id=(SELECT candidate.id FROM storm_leads.outbox candidate WHERE candidate.delivered_at IS NULL
           AND candidate.available_at <= $3 AND (candidate.lease_until IS NULL OR candidate.lease_until < $3)
           AND NOT EXISTS(SELECT 1 FROM storm_leads.outbox previous WHERE previous.lead_id=candidate.lead_id
             AND previous.channel=candidate.channel AND previous.delivered_at IS NULL
             AND previous.event_sequence < candidate.event_sequence)
           ORDER BY candidate.available_at,candidate.event_sequence FOR UPDATE SKIP LOCKED LIMIT 1)
         RETURNING *`,
        [lease, new Date(time + 60_000).toISOString(), iso],
      );
      return claimed.rows[0];
    });
    if (!row) break;
    const target = destination(env, row.channel);
    let code: string | null = null;
    if (!target) code = 'not_configured';
    else {
      try {
        const response = await fetchImpl(target.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': row.id,
            ...(target.token ? { Authorization: `Bearer ${target.token}` } : {}),
          },
          body: JSON.stringify(normalizeOutboxPayload(row.payload)),
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(8_000),
        });
        if (!response.ok) code = `http_${response.status}`;
        await response.body?.cancel().catch(() => {});
      } catch (error) {
        code = error instanceof InvalidOutboxPayload ? 'invalid_payload' : 'delivery_unavailable';
      }
    }
    const attempts = row.attempts + (target ? 1 : 0);
    const delay = target
      ? Math.min(24 * 60 * 60_000, 30_000 * 2 ** Math.min(attempts - 1, 12))
      : 60 * 60_000;
    await database.transaction(async (transaction) => {
      const updated = await transaction.query<{ id: string }>(
        `UPDATE storm_leads.outbox SET attempts=$1,available_at=$2,delivered_at=$3,
         last_error_code=$4,lease_until=NULL,lease_token=NULL
         WHERE id=$5 AND lease_token=$6 RETURNING id`,
        [attempts, new Date(time + delay).toISOString(), code ? null : iso, code, row.id, lease],
      );
      if (!updated.rows.length) return;
      const column = row.channel === 'crm' ? 'crm_sync_status' : 'notification_status';
      await transaction.query(
        `UPDATE storm_leads.leads SET ${column}=CASE
          WHEN $1 <> 'delivered' THEN $1
          WHEN EXISTS(SELECT 1 FROM storm_leads.outbox WHERE lead_id=$2 AND channel=$3 AND delivered_at IS NULL)
            THEN 'pending' ELSE 'delivered' END WHERE id=$2`,
        [
          code ? (code === 'not_configured' ? 'awaiting_configuration' : 'retrying') : 'delivered',
          row.lead_id,
          row.channel,
        ],
      );
    });
    if (!code) result.delivered++;
    else if (code === 'not_configured') result.deferred++;
    else result.failed++;
  }
  return result;
}
