BEGIN;
CREATE TABLE reconciliation_cases(
 id uuid PRIMARY KEY,
 provider text NOT NULL,external_id text NOT NULL,
 state text NOT NULL DEFAULT 'open' CHECK(state IN ('open','investigating','resolved')),
 assigned_to uuid REFERENCES accounts(id),
 version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(provider,external_id),
 FOREIGN KEY(provider,external_id) REFERENCES capture_resolutions(provider,external_id)
);
CREATE INDEX reconciliation_open_idx ON reconciliation_cases(created_at,id) WHERE state='open';
CREATE FUNCTION open_reconciliation_cases(p_limit integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
 IF p_limit IS NULL OR p_limit<1 OR p_limit>100 THEN RAISE EXCEPTION 'invalid limit' USING ERRCODE='22023'; END IF;
 INSERT INTO reconciliation_cases(id,provider,external_id)
 SELECT gen_random_uuid(),r.provider,r.external_id FROM capture_resolutions r
 WHERE r.outcome='reconciliation_required' AND NOT EXISTS(SELECT 1 FROM reconciliation_cases c WHERE c.provider=r.provider AND c.external_id=r.external_id)
 ORDER BY r.resolved_at,r.provider,r.external_id LIMIT p_limit
 ON CONFLICT(provider,external_id) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION open_reconciliation_cases(integer) FROM PUBLIC;
COMMIT;
