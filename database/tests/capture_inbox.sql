BEGIN;
DO $$
DECLARE digest text:=repeat('a',64);
BEGIN
 IF NOT record_verified_capture('fixture','evt','ref','USD',100,digest) THEN RAISE EXCEPTION 'first event not inserted'; END IF;
 IF record_verified_capture('fixture','evt','ref','USD',100,digest) THEN RAISE EXCEPTION 'duplicate inserted'; END IF;
 BEGIN
 PERFORM record_verified_capture('fixture','evt','ref','USD',101,digest);
 RAISE EXCEPTION 'conflicting replay accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 IF (SELECT count(*) FROM capture_inbox WHERE provider='fixture' AND external_id='evt')<>1 THEN RAISE EXCEPTION 'wrong event count'; END IF;
END $$;
ROLLBACK;
