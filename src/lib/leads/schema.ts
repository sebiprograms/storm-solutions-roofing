export const LEAD_SCHEMA_VERSION = 1;

export const leadSchemaSql = `
CREATE SCHEMA IF NOT EXISTS storm_leads;
REVOKE ALL ON SCHEMA storm_leads FROM PUBLIC;

CREATE TABLE IF NOT EXISTS storm_leads.schema_versions (
  version integer PRIMARY KEY,
  installed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS storm_leads.leads (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  address text NOT NULL,
  address_parts jsonb,
  requested_service text NOT NULL,
  lead_source text NOT NULL,
  customer_notes text NOT NULL DEFAULT '',
  lead_status text NOT NULL DEFAULT 'new_lead'
    CHECK (lead_status IN ('new_lead','estimator_started','property_located','estimate_completed',
      'estimator_abandoned','contacted','inspection_scheduled','quote_provided','won','lost')),
  submitted_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  contact_consent boolean NOT NULL CHECK (contact_consent = true),
  consent_at timestamptz NOT NULL,
  consent_policy_version text NOT NULL DEFAULT '2026-12-06',
  attribution jsonb NOT NULL DEFAULT '{}',
  submission_key text NOT NULL UNIQUE,
  submission_hash text NOT NULL,
  dedupe_fingerprint text NOT NULL,
  estimator_status text NOT NULL DEFAULT 'not_started'
    CHECK (estimator_status IN ('not_started','in_progress','manual_assessment','completed','abandoned')),
  property_result jsonb,
  lookup_lease_until timestamptz,
  lookup_lease_token uuid,
  estimate_result jsonb,
  property_coordinates jsonb,
  confirmed_building_footprint jsonb,
  estimated_roof_footprint_sqft numeric,
  estimated_roof_surface_sqft numeric,
  roof_pitch numeric,
  roofing_material text,
  estimated_price_low numeric,
  estimated_price_high numeric,
  measurement_confidence text,
  completed_at timestamptz,
  crm_sync_status text NOT NULL DEFAULT 'pending',
  notification_status text NOT NULL DEFAULT 'pending'
);
CREATE INDEX IF NOT EXISTS leads_dedupe_idx ON storm_leads.leads (dedupe_fingerprint, submitted_at);
CREATE INDEX IF NOT EXISTS leads_status_idx ON storm_leads.leads (lead_status, submitted_at);
CREATE INDEX IF NOT EXISTS leads_estimator_expiry_idx ON storm_leads.leads(updated_at)
  WHERE estimator_status='in_progress';

CREATE TABLE IF NOT EXISTS storm_leads.submission_keys (
  submission_key text PRIMARY KEY,
  lead_id uuid NOT NULL REFERENCES storm_leads.leads(id),
  submission_hash text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS storm_leads.estimator_sessions (
  token_hash text PRIMARY KEY,
  lead_id uuid NOT NULL REFERENCES storm_leads.leads(id),
  created_at timestamptz NOT NULL,
  last_activity_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  absolute_expires_at timestamptz NOT NULL,
  lookup_lease_until timestamptz,
  lookup_lease_token uuid,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS estimator_sessions_lead_idx ON storm_leads.estimator_sessions (lead_id);
CREATE INDEX IF NOT EXISTS estimator_sessions_expiry_idx ON storm_leads.estimator_sessions (expires_at);

CREATE TABLE IF NOT EXISTS storm_leads.events (
  id uuid PRIMARY KEY,
  event_sequence bigint GENERATED ALWAYS AS IDENTITY NOT NULL UNIQUE,
  lead_id uuid NOT NULL REFERENCES storm_leads.leads(id),
  event_name text NOT NULL,
  occurred_at timestamptz NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS storm_leads.outbox (
  id uuid PRIMARY KEY,
  lead_id uuid NOT NULL REFERENCES storm_leads.leads(id),
  channel text NOT NULL CHECK (channel IN ('crm','notification')),
  event_name text NOT NULL,
  event_key text NOT NULL UNIQUE,
  event_sequence bigint NOT NULL,
  payload jsonb NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL,
  lease_until timestamptz,
  lease_token uuid,
  delivered_at timestamptz,
  last_error_code text,
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS outbox_pending_idx ON storm_leads.outbox (available_at)
  WHERE delivered_at IS NULL;
CREATE INDEX IF NOT EXISTS outbox_order_idx ON storm_leads.outbox (lead_id,channel,event_sequence)
  WHERE delivered_at IS NULL;

CREATE TABLE IF NOT EXISTS storm_leads.rate_limits (
  bucket text PRIMARY KEY,
  count integer NOT NULL,
  reset_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limits_expiry_idx ON storm_leads.rate_limits (reset_at);

ALTER TABLE storm_leads.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE storm_leads.submission_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE storm_leads.estimator_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE storm_leads.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE storm_leads.outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE storm_leads.rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA storm_leads FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA storm_leads FROM PUBLIC;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'storm_leads_app') THEN
    CREATE ROLE storm_leads_app NOLOGIN;
  END IF;
END $$;
GRANT USAGE ON SCHEMA storm_leads TO storm_leads_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON storm_leads.leads, storm_leads.estimator_sessions,
  storm_leads.events, storm_leads.outbox, storm_leads.rate_limits, storm_leads.submission_keys TO storm_leads_app;
GRANT SELECT ON storm_leads.schema_versions TO storm_leads_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA storm_leads TO storm_leads_app;

DO $$ DECLARE table_name text; BEGIN
  FOREACH table_name IN ARRAY ARRAY['leads','submission_keys','estimator_sessions','events','outbox','rate_limits'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storm_leads'
      AND tablename = table_name AND policyname = 'server_lead_service') THEN
      EXECUTE format('CREATE POLICY server_lead_service ON storm_leads.%I TO storm_leads_app USING (true) WITH CHECK (true)', table_name);
    END IF;
  END LOOP;
END $$;

INSERT INTO storm_leads.schema_versions(version) VALUES (1) ON CONFLICT DO NOTHING;
`;
