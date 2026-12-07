-- Operational template; run as the database administrator after deployment.
-- Requires pg_cron, http (in extensions) and Vault, the storm_leads migration,
-- and preexisting Vault secrets named storm_leads_jobs_token and
-- storm_leads_site_origin. Optional storm_leads_deployment_bypass supports
-- an authorized protected Vercel preview. No secret values belong in this file.
-- Applying this template activates the named job. It makes no immediate HTTP call.

BEGIN;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '5s';

DO $prerequisites$
BEGIN
  IF to_regnamespace('storm_leads') IS NULL
    OR to_regclass('vault.decrypted_secrets') IS NULL
    OR to_regclass('cron.job') IS NULL
    OR to_regprocedure('cron.schedule(text,text,text)') IS NULL
    OR to_regprocedure('extensions.http(extensions.http_request)') IS NULL
  THEN
    RAISE EXCEPTION 'Lead migration, Vault, pg_cron and the extensions.http client must be installed first.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM cron.job
    WHERE jobname = 'storm-lead-jobs' AND username <> current_user
  ) THEN
    RAISE EXCEPTION 'The existing lead schedule belongs to another database operator.';
  END IF;
END;
$prerequisites$;

-- No HTTP request/header queue is created. Protect the Vault data and scheduler.
REVOKE ALL ON SCHEMA vault, cron FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA vault, cron FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA vault, cron FROM PUBLIC;
-- Preserve managed extension function ACLs, including Vault's decryption chain.

DO $permissions$
DECLARE
  restricted_role text;
BEGIN
  FOREACH restricted_role IN ARRAY ARRAY[
    'anon', 'authenticated', 'storm_leads_app', 'storm_lead_runtime'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = restricted_role) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA vault, cron FROM %I', restricted_role);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA vault, cron FROM %I', restricted_role);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA vault, cron FROM %I', restricted_role);
    END IF;
  END LOOP;
END;
$permissions$;

-- Invoker rights are intentional: only the privileged cron owner can read Vault.
-- Validate again on every invocation, including after a secret is rotated.
DROP FUNCTION IF EXISTS storm_leads.dispatch_scheduled_jobs(boolean);
CREATE FUNCTION storm_leads.dispatch_scheduled_jobs(validate_only boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $dispatch$
DECLARE
  jobs_token text;
  site_origin text;
  deployment_bypass text;
  request_headers extensions.http_header[];
  response_status integer;
BEGIN
  SELECT decrypted_secret INTO jobs_token
  FROM vault.decrypted_secrets WHERE name = 'storm_leads_jobs_token';
  SELECT decrypted_secret INTO site_origin
  FROM vault.decrypted_secrets WHERE name = 'storm_leads_site_origin';
  SELECT decrypted_secret INTO deployment_bypass
  FROM vault.decrypted_secrets WHERE name = 'storm_leads_deployment_bypass';

  IF jobs_token IS NULL OR length(jobs_token) NOT BETWEEN 32 AND 512
    OR jobs_token !~ '^[A-Za-z0-9._~+/-]+={0,2}$'
  THEN
    RAISE EXCEPTION 'The named worker token is missing or invalid.';
  END IF;
  IF deployment_bypass IS NOT NULL AND (
    length(deployment_bypass) NOT BETWEEN 1 AND 2048
    OR deployment_bypass !~ '^[!-~]+$'
  ) THEN
    RAISE EXCEPTION 'The optional deployment access token is invalid.';
  END IF;
  -- A canonical public HTTPS DNS origin only: no credentials, port, path,
  -- query, fragment, IP literal, trailing slash or local-only hostname.
  IF site_origin IS NULL OR length(site_origin) > 255
    OR site_origin !~ '^https://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
    OR site_origin ~ '^https://[0-9.]+$'
    OR site_origin ~ '\.(localhost|local|internal|test|invalid|example)$'
  THEN
    RAISE EXCEPTION 'The named site origin must be a canonical public HTTPS origin.';
  END IF;
  IF validate_only THEN
    RETURN NULL;
  END IF;

  request_headers := ARRAY[
    ROW('Authorization', 'Bearer ' || jobs_token)::extensions.http_header
  ];
  IF deployment_bypass IS NOT NULL THEN
    request_headers := array_append(request_headers,
      ROW('x-vercel-protection-bypass', deployment_bypass)::extensions.http_header);
  END IF;

  BEGIN
    -- Transaction-local options do not change unrelated jobs' sessions.
    PERFORM set_config('http.curlopt_timeout_ms', '55000', true);
    PERFORM set_config('http.curlopt_connecttimeout_ms', '10000', true);
    -- HEAD is the supported no-redirect method in pgsql-http. Other methods
    -- hardcode redirect following; FOLLOWLOCATION is not a supported GUC.
    -- The protected HEAD route runs the same bounded worker with no body.
    SELECT response.status INTO response_status
    FROM extensions.http(ROW(
      'HEAD', site_origin || '/api/internal/leads/jobs',
      request_headers, NULL, NULL
    )::extensions.http_request) AS response;
    IF response_status IS NULL OR response_status NOT BETWEEN 200 AND 299 THEN
      RAISE EXCEPTION 'Lead worker invocation failed.';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Retain no remote payload, headers, credential or raw curl error.
    RAISE EXCEPTION 'Lead worker invocation failed.' USING ERRCODE = 'P0001';
  END;
  RETURN response_status;
END;
$dispatch$;

REVOKE ALL ON FUNCTION storm_leads.dispatch_scheduled_jobs(boolean) FROM PUBLIC;
DO $function_permissions$
DECLARE
  restricted_role text;
BEGIN
  FOREACH restricted_role IN ARRAY ARRAY[
    'anon', 'authenticated', 'storm_leads_app', 'storm_lead_runtime'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = restricted_role) THEN
      EXECUTE format(
        'REVOKE ALL ON FUNCTION storm_leads.dispatch_scheduled_jobs(boolean) FROM %I',
        restricted_role
      );
      IF has_schema_privilege(restricted_role, 'vault', 'USAGE')
        OR has_schema_privilege(restricted_role, 'cron', 'USAGE')
        OR has_table_privilege(restricted_role, 'vault.decrypted_secrets', 'SELECT')
        OR has_function_privilege(restricted_role, 'storm_leads.dispatch_scheduled_jobs(boolean)', 'EXECUTE')
      THEN
        RAISE EXCEPTION 'A restricted role inherits scheduler privileges; remove that membership before proceeding.';
      END IF;
    END IF;
  END LOOP;
END;
$function_permissions$;

-- Fail before scheduling if either secret is missing or malformed.
SELECT storm_leads.dispatch_scheduled_jobs(true);

-- Same operator + same case-sensitive name updates the existing job.
SELECT cron.schedule(
  'storm-lead-jobs',
  '*/5 * * * *',
  'SELECT storm_leads.dispatch_scheduled_jobs(false);'
);

COMMIT;
