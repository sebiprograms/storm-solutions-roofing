-- Data-only repair after deploying the Postgres JSON wire-text codec.
-- Decode one level only when the result has the column's expected object/array type.
-- SQL NULL, JSON null, scalar strings and malformed JSON are preserved.
BEGIN;

DO $$
DECLARE
  target record;
  candidate record;
  decoded jsonb;
BEGIN
  FOR target IN
    SELECT * FROM (VALUES
      ('leads', 'address_parts', 'object'),
      ('leads', 'attribution', 'object'),
      ('leads', 'property_result', 'object'),
      ('leads', 'estimate_result', 'object'),
      ('leads', 'property_coordinates', 'object'),
      ('leads', 'confirmed_building_footprint', 'array'),
      ('events', 'details', 'object'),
      ('outbox', 'payload', 'object')
    ) AS targets(table_name, column_name, expected_type)
  LOOP
    FOR candidate IN EXECUTE format(
      'SELECT id, %I #>> ''{}'' AS serialized FROM storm_leads.%I WHERE jsonb_typeof(%I) = ''string''',
      target.column_name, target.table_name, target.column_name
    )
    LOOP
      BEGIN
        decoded := candidate.serialized::jsonb;
      EXCEPTION WHEN invalid_text_representation THEN
        CONTINUE;
      END;

      IF jsonb_typeof(decoded) = target.expected_type THEN
        EXECUTE format(
          'UPDATE storm_leads.%I SET %I = $1 WHERE id = $2 AND jsonb_typeof(%I) = ''string'' AND %I #>> ''{}'' = $3',
          target.table_name, target.column_name, target.column_name, target.column_name
        ) USING decoded, candidate.id, candidate.serialized;
      END IF;
    END LOOP;
  END LOOP;
END $$;

COMMIT;
