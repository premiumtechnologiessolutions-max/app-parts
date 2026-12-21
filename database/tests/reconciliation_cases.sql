BEGIN;
SELECT record_verified_capture('reconcile_fixture','evt','unknown','USD',100,repeat('c',64));
INSERT INTO capture_resolutions(provider,external_id,outcome,reason) VALUES('reconcile_fixture','evt','reconciliation_required','unknown_reference');
DO $$
BEGIN
 IF open_reconciliation_cases(10)<>1 THEN RAISE EXCEPTION 'case missing'; END IF;
 IF open_reconciliation_cases(10)<>0 THEN RAISE EXCEPTION 'duplicate case'; END IF;
 IF NOT EXISTS(SELECT 1 FROM reconciliation_cases WHERE provider='reconcile_fixture' AND external_id='evt' AND state='open') THEN RAISE EXCEPTION 'wrong state'; END IF;
END $$;
ROLLBACK;
