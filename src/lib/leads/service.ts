import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  estimateSelectionSchema,
  formatPropertyAddress,
  propertyAddressSchema,
  type EstimateSelection,
  type EstimatorSnapshot,
  type PropertyAddress,
  type RoofEstimate,
  type RoofProperty,
} from '../estimator-contract';
import {
  calculateEstimate,
  provisionalFlatPricingAllowed,
  roofMaterialPricing,
} from '../roof-estimate';
import { locatePublicRoofProperty } from '../public-roof-property';
import { estimateConfirmedRoof, InvalidRoofOutline } from '../confirmed-roof';
import { attachLidarResearch } from '../lidar-research';
import { getLeadDatabase, type LeadDatabase } from './database';
import { createAddressSearch } from '../address-search';
import { normalizeAddressText } from '../address-normalization';
import type { ValidatedAddress } from '../address-search-contract';
import { dispatchLeadOutbox, enqueueLeadEvent } from './outbox';
import { fieldErrors, leadInputSchema, sanitizeAttribution } from './validation';
import type {
  EstimatorSession,
  EstimatorStart,
  LeadEnvironment,
  LeadInput,
  LeadReceipt,
  LeadRecord,
  LeadServiceDependencies,
  LeadStatus,
} from './types';

export const ESTIMATOR_IDLE_MS = 30 * 60_000;
export const ESTIMATOR_ABSOLUTE_MS = 24 * 60 * 60_000;
const DEDUPLICATION_MS = 10 * 60_000;

export class LeadServiceError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'LeadServiceError';
  }
}

type Row = Record<string, unknown>;

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}

function json<T>(value: unknown): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T;
}

export function leadFromRow(row: Row): LeadRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    phone: String(row.phone),
    address: String(row.address),
    addressParts: row.address_parts ? json<PropertyAddress>(row.address_parts) : null,
    ...(row.validated_address
      ? { validatedAddress: json<ValidatedAddress>(row.validated_address) }
      : {}),
    service: String(row.requested_service),
    source: String(row.lead_source),
    notes: String(row.customer_notes),
    status: row.lead_status as LeadStatus,
    submittedAt: iso(row.submitted_at),
    updatedAt: iso(row.updated_at),
    consent: true,
    consentAt: iso(row.consent_at),
    attribution: json(row.attribution),
    estimatorStatus: row.estimator_status as LeadRecord['estimatorStatus'],
    property: row.property_result ? json<RoofProperty>(row.property_result) : null,
    estimate: row.estimate_result ? json<RoofEstimate>(row.estimate_result) : null,
    completedAt: row.completed_at ? iso(row.completed_at) : null,
    crmSyncStatus: String(row.crm_sync_status),
    notificationStatus: String(row.notification_status),
  };
}

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function snapshot(lead: LeadRecord, expiresAt: string, env: LeadEnvironment): EstimatorSnapshot {
  let estimate =
    lead.estimatorStatus === 'manual_assessment' && lead.estimate?.status === 'completed'
      ? null
      : lead.estimate;
  const flatPriceWithheld =
    estimate?.material === 'flat-roofing' &&
    estimate.status === 'completed' &&
    (!roofMaterialPricing('flat-roofing', env) ||
      (estimate.pricingApproval !== 'approved' &&
        !(estimate.pricingApproval === 'provisional' && provisionalFlatPricingAllowed(env))));
  if (flatPriceWithheld && estimate) {
    estimate = {
      ...estimate,
      status: 'manual_assessment',
      priceLow: null,
      priceHigh: null,
      message:
        'Your roof information is saved. Our team will confirm the flat roofing system and price after a free inspection.',
    };
  }
  let property =
    lead.estimatorStatus === 'manual_assessment' && lead.property?.status === 'located' && !estimate
      ? {
          ...lead.property,
          message: 'Your request is saved. Our team can discuss a manual roof assessment with you.',
        }
      : lead.property;
  if (property?.lidarResearch) {
    property = { ...property };
    delete property.lidarResearch;
  }
  return {
    leadId: lead.id,
    expiresAt,
    address: lead.address,
    stage: flatPriceWithheld
      ? 'manual_assessment'
      : lead.estimatorStatus === 'completed'
        ? 'completed'
        : lead.estimatorStatus === 'manual_assessment'
          ? 'manual_assessment'
          : lead.property?.status === 'located' || lead.property?.status === 'selection_required'
            ? 'property_located'
            : 'lead_saved',
    property,
    estimate,
  };
}

function manualProperty(message: string): RoofProperty {
  return {
    status: 'manual_assessment',
    coordinates: null,
    footprintSqFt: null,
    footprint: null,
    roofAreaSqFt: null,
    pitchRise: null,
    confidence: 'unavailable',
    source: 'manual-assessment',
    sourceUrl: null,
    attribution: [],
    assumptions: [],
    message,
    requiresConfirmation: false,
  };
}

export function createLeadService({
  db,
  env,
  now = Date.now,
  fetchImpl = fetch,
  locateProperty: locate = (address, validatedAddress) =>
    locatePublicRoofProperty(address, { env, fetchImpl, validatedAddress }),
  calculateEstimate: calculate = (property, selection) =>
    calculateEstimate(property, selection, env),
}: LeadServiceDependencies & { db: LeadDatabase }) {
  const timestamp = () => new Date(now()).toISOString();

  async function createLeadInTransaction(
    transaction: LeadDatabase,
    input: LeadInput,
    estimator = false,
    validatedAddress?: ValidatedAddress,
  ): Promise<{ record: LeadRecord; created: boolean }> {
    const parsed = leadInputSchema.safeParse(input);
    if (!parsed.success)
      throw new LeadServiceError(
        400,
        'Please check the highlighted fields.',
        fieldErrors(parsed.error),
      );
    const value = parsed.data;
    const address =
      typeof value.address === 'string' ? value.address : formatPropertyAddress(value.address);
    const parts = typeof value.address === 'string' ? null : value.address;
    const canonical = {
      name: value.name.toLowerCase().replace(/\s+/g, ' '),
      email: value.email,
      phone: value.phone.replace(/\D/g, ''),
      address: address.toLowerCase().replace(/\s+/g, ' '),
      service: value.service,
      source: value.source,
      notes: value.notes,
    };
    const fingerprint = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
    const submissionKey = `${value.source}:${value.requestId ?? randomUUID()}`;
    await transaction.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [
      `submission:${submissionKey}`,
    ]);
    await transaction.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [fingerprint]);
    const existingKey = await transaction.query<Row>(
      'SELECT l.*,s.submission_hash AS original_hash FROM storm_leads.submission_keys s JOIN storm_leads.leads l ON l.id=s.lead_id WHERE s.submission_key=$1',
      [submissionKey],
    );
    if (existingKey.rows[0]) {
      if (existingKey.rows[0].original_hash !== fingerprint)
        throw new LeadServiceError(
          409,
          'This submission has already been used. Please start a new request.',
        );
      return { record: leadFromRow(existingKey.rows[0]), created: false };
    }
    const recent = await transaction.query<Row>(
      `SELECT * FROM storm_leads.leads WHERE dedupe_fingerprint=$1 AND submitted_at >= $2
       ORDER BY submitted_at DESC LIMIT 1`,
      [fingerprint, new Date(now() - DEDUPLICATION_MS).toISOString()],
    );
    if (recent.rows[0]) {
      if (estimator)
        throw new LeadServiceError(
          409,
          'A request with these details was recently saved. Resume it in your original browser, or contact us for help.',
        );
      await transaction.query(
        'INSERT INTO storm_leads.submission_keys(submission_key,lead_id,submission_hash,created_at) VALUES($1,$2,$3,$4)',
        [submissionKey, recent.rows[0].id, fingerprint, timestamp()],
      );
      return { record: leadFromRow(recent.rows[0]), created: false };
    }
    const time = timestamp();
    const created = await transaction.query<Row>(
      `INSERT INTO storm_leads.leads
       (id,name,email,phone,address,address_parts,requested_service,lead_source,customer_notes,
        lead_status,submitted_at,updated_at,contact_consent,consent_at,attribution,submission_key,
        submission_hash,dedupe_fingerprint,estimator_status${validatedAddress ? ',validated_address' : ''})
       VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$11,true,$11,$12::jsonb,$13,$14,$14,$15${validatedAddress ? ',$16::jsonb' : ''})
       RETURNING *`,
      [
        randomUUID(),
        value.name,
        value.email,
        value.phone,
        address,
        parts ? JSON.stringify(parts) : null,
        value.service,
        value.source,
        value.notes,
        estimator ? 'estimator_started' : 'new_lead',
        time,
        JSON.stringify(sanitizeAttribution(value.attribution)),
        submissionKey,
        fingerprint,
        estimator ? 'in_progress' : 'not_started',
        ...(validatedAddress ? [JSON.stringify(validatedAddress)] : []),
      ],
    );
    const record = leadFromRow(created.rows[0]);
    await transaction.query(
      'INSERT INTO storm_leads.submission_keys(submission_key,lead_id,submission_hash,created_at) VALUES($1,$2,$3,$4)',
      [submissionKey, record.id, fingerprint, time],
    );
    await enqueueLeadEvent(transaction, record, 'roofing.lead.created', time);
    return { record, created: true };
  }

  async function createLead(input: LeadInput): Promise<LeadReceipt> {
    const saved = await db.transaction((transaction) =>
      createLeadInTransaction(transaction, input),
    );
    return {
      leadId: saved.record.id,
      created: saved.created,
      submittedAt: saved.record.submittedAt,
      localOnly: db.localOnly,
    };
  }

  async function startEstimator(input: EstimatorStart): Promise<EstimatorSession> {
    const address = propertyAddressSchema.safeParse(input.address);
    if (!address.success)
      throw new LeadServiceError(
        400,
        'Enter the complete property address.',
        fieldErrors(address.error),
      );
    const { addressSelectionId, ...details } = input;
    let validatedAddress: ValidatedAddress | undefined;
    if (env.ADDRESS_AUTOCOMPLETE_ENABLED === 'true') {
      if (!addressSelectionId)
        throw new LeadServiceError(400, 'Choose your property address from the suggestions.', {
          addressSelectionId: 'Choose a validated address from the list.',
        });
      let selected: ValidatedAddress | null;
      try {
        selected = await createAddressSearch(db).resolve(addressSelectionId);
      } catch {
        throw new LeadServiceError(
          503,
          'Address validation is temporarily unavailable. Please try again or call us.',
        );
      }
      if (
        !selected ||
        !(['line1', 'city', 'state', 'postalCode'] as const).every(
          (field) =>
            normalizeAddressText(address.data[field]) === normalizeAddressText(selected[field]),
        )
      )
        throw new LeadServiceError(
          400,
          'Choose your property address from the suggestions again.',
          {
            addressSelectionId: 'This selection has changed. Please choose the address again.',
          },
        );
      validatedAddress = selected;
      details.address = {
        line1: selected.line1,
        city: selected.city,
        state: selected.state,
        postalCode: selected.postalCode,
      };
    }
    return db.transaction(async (transaction) => {
      const saved = await createLeadInTransaction(transaction, details, true, validatedAddress);
      let record = saved.record;
      if (record.estimatorStatus === 'abandoned') {
        const resumed = await transaction.query<Row>(
          `UPDATE storm_leads.leads SET estimator_status='in_progress',updated_at=$1,crm_sync_status='pending',
           lead_status=CASE WHEN lead_status='estimator_abandoned' THEN 'estimator_started' ELSE lead_status END
           WHERE id=$2 RETURNING *`,
          [timestamp(), record.id],
        );
        record = leadFromRow(resumed.rows[0]);
        await enqueueLeadEvent(
          transaction,
          record,
          'roofing.estimator.resumed',
          timestamp(),
          randomUUID(),
          ['crm'],
        );
      }
      const token = randomBytes(32).toString('base64url');
      const time = now();
      const expiresAt = new Date(time + ESTIMATOR_IDLE_MS).toISOString();
      await transaction.query(
        `INSERT INTO storm_leads.estimator_sessions
         (token_hash,lead_id,created_at,last_activity_at,expires_at,absolute_expires_at)
         VALUES($1,$2,$3,$3,$4,$5)`,
        [
          tokenHash(token),
          record.id,
          new Date(time).toISOString(),
          expiresAt,
          new Date(time + ESTIMATOR_ABSOLUTE_MS).toISOString(),
        ],
      );
      return { token, estimation: snapshot(record, expiresAt, env) };
    });
  }

  async function expireSessions(leadId?: string) {
    const time = timestamp();
    return db.transaction(async (transaction) => {
      const expired = await transaction.query<Row>(
        `WITH candidates AS (
         SELECT l.id FROM storm_leads.leads l WHERE l.estimator_status='in_progress'
           AND ($2::uuid IS NULL OR l.id=$2::uuid)
           AND EXISTS (SELECT 1 FROM storm_leads.estimator_sessions s WHERE s.lead_id=l.id)
           AND NOT EXISTS (SELECT 1 FROM storm_leads.estimator_sessions s WHERE s.lead_id=l.id
             AND s.revoked_at IS NULL AND s.expires_at > $1 AND s.absolute_expires_at > $1)
         ORDER BY l.updated_at LIMIT 100 FOR UPDATE OF l SKIP LOCKED)
         UPDATE storm_leads.leads l SET estimator_status='abandoned',
         lead_status=CASE WHEN lead_status IN ('estimator_started','property_located') THEN 'estimator_abandoned' ELSE lead_status END,
         updated_at=$1,crm_sync_status='pending'
         WHERE l.id IN (SELECT id FROM candidates)
         RETURNING l.*`,
        [time, leadId ?? null],
      );
      for (const row of expired.rows)
        await enqueueLeadEvent(
          transaction,
          leadFromRow(row),
          'roofing.estimator.abandoned',
          time,
          randomUUID(),
          ['crm'],
        );
      await transaction.query('DELETE FROM storm_leads.rate_limits WHERE reset_at <= $1', [time]);
      return expired.rows.length;
    });
  }

  async function getSession(token: string): Promise<EstimatorSnapshot | null> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const hash = tokenHash(token);
    const time = now();
    const expiresAt = new Date(time + ESTIMATOR_IDLE_MS).toISOString();
    const row = await db.transaction(async (transaction) => {
      const updated = await transaction.query<Row>(
        `UPDATE storm_leads.estimator_sessions SET last_activity_at=$1,
         expires_at=LEAST($2::timestamptz,absolute_expires_at)
         WHERE token_hash=$3 AND revoked_at IS NULL AND expires_at > $1 AND absolute_expires_at > $1
         RETURNING lead_id,expires_at`,
        [new Date(time).toISOString(), expiresAt, hash],
      );
      if (!updated.rows[0]) return null;
      const lead = await transaction.query<Row>('SELECT * FROM storm_leads.leads WHERE id=$1', [
        updated.rows[0].lead_id,
      ]);
      if (!lead.rows[0]) return null;
      return { lead: leadFromRow(lead.rows[0]), expiresAt: iso(updated.rows[0].expires_at) };
    });
    if (!row) {
      const expired = await db.query<Row>(
        'SELECT lead_id FROM storm_leads.estimator_sessions WHERE token_hash=$1',
        [hash],
      );
      if (expired.rows[0]) await expireSessions(String(expired.rows[0].lead_id));
      return null;
    }
    return snapshot(row.lead, row.expiresAt, env);
  }

  async function requireSession(token: string) {
    const session = await getSession(token);
    if (!session)
      throw new LeadServiceError(
        401,
        'Your estimate session has expired. Please share your details to start again.',
      );
    const result = await db.query<Row>('SELECT * FROM storm_leads.leads WHERE id=$1', [
      session.leadId,
    ]);
    const row = result.rows[0];
    return {
      session,
      lead: leadFromRow(row),
      lookupInProgress: Boolean(
        row.lookup_lease_token &&
          row.lookup_lease_until &&
          new Date(iso(row.lookup_lease_until)).getTime() > now(),
      ),
    };
  }

  async function locateSavedProperty(token: string, retry = false): Promise<EstimatorSnapshot> {
    const { session, lead } = await requireSession(token);
    const legacyPublicLookup = Boolean(
      lead.property &&
        !lead.property.propertyMatch &&
        lead.property.measurementMethod !== 'licensed-roof-measurement' &&
        (lead.property.measurementMethod === 'confirmed-footprint-and-slope' ||
          lead.property.status === 'selection_required'),
    );
    const refreshesQuote = retry && legacyPublicLookup;
    const canRetry =
      retry &&
      ((lead.property?.status === 'manual_assessment' && !lead.estimate) || legacyPublicLookup);
    if (lead.property && !canRetry) return session;
    if (!lead.addressParts) return requestManualAssessment(token);
    const lookupStartedAt = Date.now();
    const lease = randomUUID();
    const claimed = await db.query<Row>(
      `UPDATE storm_leads.leads SET lookup_lease_token=$1,lookup_lease_until=$2,
       property_result=CASE WHEN $5 THEN NULL ELSE property_result END,
       estimator_status=CASE WHEN $5 THEN 'in_progress' ELSE estimator_status END,
       estimate_result=CASE WHEN $6 THEN NULL ELSE estimate_result END,
       estimated_price_low=CASE WHEN $6 THEN NULL ELSE estimated_price_low END,
       estimated_price_high=CASE WHEN $6 THEN NULL ELSE estimated_price_high END,
       estimated_roof_footprint_sqft=CASE WHEN $6 THEN NULL ELSE estimated_roof_footprint_sqft END,
       estimated_roof_surface_sqft=CASE WHEN $6 THEN NULL ELSE estimated_roof_surface_sqft END,
       property_coordinates=CASE WHEN $6 THEN NULL ELSE property_coordinates END,
       roof_pitch=CASE WHEN $6 THEN NULL ELSE roof_pitch END,
       confirmed_building_footprint=CASE WHEN $6 THEN NULL ELSE confirmed_building_footprint END,
       measurement_confidence=CASE WHEN $6 THEN NULL ELSE measurement_confidence END,
       completed_at=CASE WHEN $6 THEN NULL ELSE completed_at END
       WHERE id=$3 AND (property_result IS NULL OR ($5 AND (estimate_result IS NULL OR $6)))
       AND (lookup_lease_until IS NULL OR lookup_lease_until < $4)
       RETURNING id`,
      [
        lease,
        new Date(now() + 60_000).toISOString(),
        lead.id,
        timestamp(),
        canRetry,
        refreshesQuote,
      ],
    );
    if (!claimed.rows.length) {
      const current = await getSession(token);
      if (current?.property) return current;
      throw new LeadServiceError(
        409,
        'The property lookup is already in progress. Please try again shortly.',
      );
    }
    let property: RoofProperty;
    try {
      property = await locate(lead.addressParts, lead.validatedAddress);
      property = await attachLidarResearch(
        property,
        lead.validatedAddress,
        lead.id,
        env,
        undefined,
        Math.max(0, 55_000 - (Date.now() - lookupStartedAt)),
      );
    } catch {
      property = manualProperty(
        'We could not verify the roof outline reliably. Our team can arrange a manual assessment.',
      );
    }
    await db.transaction(async (transaction) => {
      const changed = await transaction.query<Row>(
        `UPDATE storm_leads.leads SET property_result=$1::jsonb,property_coordinates=$2::jsonb,
         estimated_roof_footprint_sqft=$3,estimated_roof_surface_sqft=$4,roof_pitch=$5,
         measurement_confidence=$6,lookup_lease_token=NULL,lookup_lease_until=NULL,updated_at=$7,
         estimator_status=CASE WHEN estimator_status='manual_assessment' OR $8='manual_assessment'
           THEN 'manual_assessment' ELSE 'in_progress' END,
         lead_status=CASE WHEN lead_status IN ('new_lead','estimator_started','property_located','estimate_completed') AND $8 IN ('located','selection_required')
           THEN 'property_located' ELSE lead_status END,crm_sync_status='pending'
         WHERE id=$9 AND lookup_lease_token=$10 RETURNING *`,
        [
          JSON.stringify(property),
          JSON.stringify(property.coordinates),
          property.footprintSqFt,
          property.roofAreaSqFt,
          property.pitchRise,
          property.confidence,
          timestamp(),
          property.status,
          lead.id,
          lease,
        ],
      );
      if (changed.rows[0])
        await enqueueLeadEvent(
          transaction,
          leadFromRow(changed.rows[0]),
          property.status === 'located' || property.status === 'selection_required'
            ? 'roofing.property.located'
            : 'roofing.property.manual_assessment',
          timestamp(),
          randomUUID(),
          ['crm'],
        );
    });
    return (
      (await getSession(token)) ??
      (() => {
        throw new LeadServiceError(401, 'Your estimate session has expired.');
      })()
    );
  }

  async function requestManualAssessment(token: string): Promise<EstimatorSnapshot> {
    const { lead } = await requireSession(token);
    await db.transaction(async (transaction) => {
      const changed = await transaction.query<Row>(
        `UPDATE storm_leads.leads SET estimator_status='manual_assessment',updated_at=$1,
         property_result=COALESCE(property_result,$2::jsonb),lookup_lease_token=NULL,lookup_lease_until=NULL,
         crm_sync_status='pending',notification_status='pending'
         WHERE id=$3 AND estimator_status <> 'manual_assessment' RETURNING *`,
        [
          timestamp(),
          JSON.stringify(
            manualProperty(
              'Your request is saved. Our team can discuss a manual roof assessment with you.',
            ),
          ),
          lead.id,
        ],
      );
      if (changed.rows[0])
        await enqueueLeadEvent(
          transaction,
          leadFromRow(changed.rows[0]),
          'roofing.assessment.requested',
          timestamp(),
        );
    });
    const current = await getSession(token);
    if (!current) throw new LeadServiceError(401, 'Your estimate session has expired.');
    return current;
  }

  async function completeEstimate(
    token: string,
    selection: EstimateSelection,
  ): Promise<EstimatorSnapshot> {
    const parsed = estimateSelectionSchema.safeParse(selection);
    if (!parsed.success)
      throw new LeadServiceError(
        400,
        'Please check the roof selections.',
        fieldErrors(parsed.error),
      );
    const { lead, lookupInProgress } = await requireSession(token);
    if (lookupInProgress)
      throw new LeadServiceError(
        409,
        'The property lookup is still in progress. Confirm the updated outline before calculating.',
      );
    let property = lead.property;
    let estimate: RoofEstimate;
    if (
      property &&
      (property.status === 'selection_required' || parsed.data.structures || property.structures)
    ) {
      try {
        const confirmed = estimateConfirmedRoof(property, parsed.data, env);
        property = confirmed.property;
        estimate = confirmed.estimate;
      } catch (error) {
        if (error instanceof InvalidRoofOutline)
          throw new LeadServiceError(400, error.message, { structures: error.message });
        throw error;
      }
    } else {
      if (
        property?.status !== 'located' ||
        !property.footprintSqFt ||
        property.confidence === 'unavailable'
      )
        return requestManualAssessment(token);
      estimate = calculate(property, parsed.data);
    }
    await db.transaction(async (transaction) => {
      const locked = await transaction.query<Row>(
        'SELECT * FROM storm_leads.leads WHERE id=$1 FOR UPDATE',
        [lead.id],
      );
      const current = leadFromRow(locked.rows[0]);
      if (
        isDeepStrictEqual(current.estimate, estimate) &&
        isDeepStrictEqual(current.property, property) &&
        current.estimatorStatus ===
          (estimate.status === 'completed' ? 'completed' : 'manual_assessment')
      )
        return;
      if (
        locked.rows[0].lookup_lease_token ||
        !current.property ||
        !isDeepStrictEqual(current.property, lead.property)
      )
        throw new LeadServiceError(
          409,
          'The property information has changed. Review the current outline before calculating again.',
        );
      const completed = estimate.status === 'completed';
      const changed = await transaction.query<Row>(
        `UPDATE storm_leads.leads SET estimate_result=$1::jsonb,estimator_status=$2,updated_at=$3,
         completed_at=$4,roofing_material=$5,estimated_roof_surface_sqft=$6,roof_pitch=$7,
         estimated_price_low=$8,estimated_price_high=$9,measurement_confidence=$10,
         confirmed_building_footprint=$11::jsonb,property_result=$13::jsonb,
         estimated_roof_footprint_sqft=$14,crm_sync_status='pending',notification_status='pending',
         lead_status=CASE WHEN lead_status IN ('new_lead','estimator_started','property_located','estimator_abandoned')
           AND $2='completed' THEN 'estimate_completed' ELSE lead_status END WHERE id=$12 RETURNING *`,
        [
          JSON.stringify(estimate),
          completed ? 'completed' : 'manual_assessment',
          timestamp(),
          completed ? timestamp() : null,
          estimate.material,
          estimate.roofAreaSqFt,
          estimate.pitchRise,
          estimate.priceLow,
          estimate.priceHigh,
          estimate.confidence,
          JSON.stringify(
            property.structures?.length
              ? property.structures.map((structure) => structure.footprint)
              : property.footprint,
          ),
          lead.id,
          JSON.stringify(property),
          property.footprintSqFt,
        ],
      );
      await enqueueLeadEvent(
        transaction,
        leadFromRow(changed.rows[0]),
        completed ? 'roofing.estimate.completed' : 'roofing.estimate.manual_assessment',
        timestamp(),
        randomUUID(),
      );
    });
    const current = await getSession(token);
    if (!current) throw new LeadServiceError(401, 'Your estimate session has expired.');
    return current;
  }

  async function consumeRateLimit(
    clientKey: string,
    action: string,
    { limit = 5, windowMs = 15 * 60_000 } = {},
  ) {
    const secret = env.LEAD_RATE_LIMIT_SECRET || env.DATABASE_URL || 'local-lead-development';
    const bucket = createHmac('sha256', secret).update(`${action}:${clientKey}`).digest('hex');
    const time = now();
    return db.transaction(async (transaction) => {
      await transaction.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [
        'lead-rate-cap',
      ]);
      await transaction.query('DELETE FROM storm_leads.rate_limits WHERE reset_at <= $1', [
        new Date(time).toISOString(),
      ]);
      const existing = await transaction.query<Row>(
        'SELECT bucket FROM storm_leads.rate_limits WHERE bucket=$1',
        [bucket],
      );
      if (!existing.rows.length) {
        const total = await transaction.query<Row>(
          'SELECT count(*) AS count FROM storm_leads.rate_limits',
        );
        if (Number(total.rows[0].count) >= 50_000) return { allowed: false, retryAfter: 60 };
      }
      const limited = await transaction.query<Row>(
        `INSERT INTO storm_leads.rate_limits(bucket,count,reset_at) VALUES($1,1,$2)
         ON CONFLICT(bucket) DO UPDATE SET count=LEAST(storm_leads.rate_limits.count+1,$3)
         RETURNING count,reset_at`,
        [bucket, new Date(time + windowMs).toISOString(), limit + 1],
      );
      const allowed = Number(limited.rows[0].count) <= limit;
      return {
        allowed,
        retryAfter: allowed
          ? 0
          : Math.max(
              1,
              Math.ceil((new Date(iso(limited.rows[0].reset_at)).getTime() - time) / 1000),
            ),
      };
    });
  }

  async function findLead(leadId: string): Promise<LeadRecord | null> {
    if (!/^[0-9a-f-]{36}$/i.test(leadId)) throw new LeadServiceError(400, 'Choose a valid lead.');
    const result = await db.query<Row>('SELECT * FROM storm_leads.leads WHERE id=$1', [leadId]);
    return result.rows[0] ? leadFromRow(result.rows[0]) : null;
  }

  async function listLeads({
    limit = 50,
    status,
    cursor,
  }: { limit?: number; status?: LeadStatus; cursor?: string } = {}) {
    const conditions: string[] = [];
    const parameters: unknown[] = [];
    if (status) {
      parameters.push(status);
      conditions.push(`lead_status=$${parameters.length}`);
    }
    if (cursor) {
      const parsed = /^[0-9a-f-]{36}$/i.test(cursor);
      if (!parsed) throw new LeadServiceError(400, 'Invalid lead cursor.');
      parameters.push(cursor);
      conditions.push(`id > $${parameters.length}::uuid`);
    }
    parameters.push(Math.max(1, Math.min(100, limit)));
    const found = await db.query<Row>(
      `SELECT * FROM storm_leads.leads ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
       ORDER BY id LIMIT $${parameters.length}`,
      parameters,
    );
    return {
      leads: found.rows.map(leadFromRow),
      nextCursor: found.rows.length === parameters.at(-1) ? String(found.rows.at(-1)!.id) : null,
    };
  }

  async function setLeadStatus(leadId: string, status: LeadStatus) {
    const statuses: LeadStatus[] = [
      'new_lead',
      'estimator_started',
      'property_located',
      'estimate_completed',
      'estimator_abandoned',
      'contacted',
      'inspection_scheduled',
      'quote_provided',
      'won',
      'lost',
    ];
    if (!/^[0-9a-f-]{36}$/i.test(leadId) || !statuses.includes(status))
      throw new LeadServiceError(400, 'Choose a valid lead and status.');
    return db.transaction(async (transaction) => {
      const existing = await transaction.query<Row>(
        'SELECT * FROM storm_leads.leads WHERE id=$1 FOR UPDATE',
        [leadId],
      );
      if (!existing.rows[0]) throw new LeadServiceError(404, 'Lead not found.');
      if (existing.rows[0].lead_status === status) return leadFromRow(existing.rows[0]);
      const updated = await transaction.query<Row>(
        "UPDATE storm_leads.leads SET lead_status=$1,updated_at=$2,crm_sync_status='pending' WHERE id=$3 RETURNING *",
        [status, timestamp(), leadId],
      );
      if (!updated.rows[0]) throw new LeadServiceError(404, 'Lead not found.');
      const record = leadFromRow(updated.rows[0]);
      await enqueueLeadEvent(
        transaction,
        record,
        'roofing.lead.status_changed',
        timestamp(),
        randomUUID(),
        ['crm'],
      );
      return record;
    });
  }

  return {
    createLead,
    startEstimator,
    getSession,
    locateProperty: locateSavedProperty,
    completeEstimate,
    requestManualAssessment,
    consumeRateLimit,
    expireSessions,
    listLeads,
    findLead,
    setLeadStatus,
    processOutbox: (limit = 5) => dispatchLeadOutbox({ database: db, env, fetchImpl, now, limit }),
    localOnly: db.localOnly,
  };
}

export type LeadService = ReturnType<typeof createLeadService>;

export async function getLeadService(env: LeadEnvironment = process.env): Promise<LeadService> {
  return createLeadService({ db: await getLeadDatabase(env), env });
}
