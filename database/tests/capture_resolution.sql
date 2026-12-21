BEGIN;
INSERT INTO ledger_accounts(id,currency,name) VALUES('40000000-0000-0000-0000-000000000001','USD','Fixture clearing'),('40000000-0000-0000-0000-000000000002','USD','Fixture funds');
INSERT INTO payment_ledger_mapping VALUES('fixture','USD','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002');
SELECT record_verified_capture('fixture','unmatched','unknown','USD',100,repeat('b',64));
INSERT INTO capture_resolutions(provider,external_id,outcome,reason) VALUES('fixture','unmatched','reconciliation_required','unknown_reference');
DO $$
BEGIN
 BEGIN
 INSERT INTO capture_resolutions(provider,external_id,outcome,reason) VALUES('fixture','unmatched','reconciliation_required','duplicate');
 RAISE EXCEPTION 'duplicate resolution accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
 INSERT INTO payment_ledger_mapping VALUES('invalid','USD','40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001');
 RAISE EXCEPTION 'same account accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
