BEGIN;
-- Bind a database once. A backup carries its mode even if all example offers are removed.
CREATE TABLE installation_mode (
  single boolean PRIMARY KEY DEFAULT true CHECK (single),
  mode text NOT NULL CHECK (mode IN ('demo','live'))
);
-- Before this migration the demo seed always created the deterministic account:clerk.
INSERT INTO installation_mode(mode)
SELECT 'demo' WHERE EXISTS (SELECT 1 FROM accounts WHERE id='fa507cd8-29c9-4d54-8cdb-9cd619b9e38e')
  OR EXISTS (SELECT 1 FROM fitment_evidence WHERE source='demo');

CREATE FUNCTION deny_mode_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'installation mode is immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER keep_installation_mode BEFORE UPDATE OR DELETE OR TRUNCATE ON installation_mode
FOR EACH STATEMENT EXECUTE FUNCTION deny_mode_change();
COMMIT;
