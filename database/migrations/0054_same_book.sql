BEGIN;
-- A second phone, or the next one, opens the same garage: a code from the first, good once and for fifteen minutes.
-- Only for a driver. A shop's or an admin's device lets others in its own way, so no code here ever carries those rights.
CREATE TABLE device_codes(
 token_hash bytea PRIMARY KEY CHECK(octet_length(token_hash)=32),
 account_id uuid NOT NULL REFERENCES accounts(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL CHECK(expires_at>created_at)
);
CREATE INDEX device_codes_account ON device_codes(account_id);
CREATE FUNCTION drives_only(p_account uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM accounts WHERE id=p_account AND status='active')
  AND NOT EXISTS(SELECT 1 FROM memberships WHERE account_id=p_account)
  AND NOT EXISTS(SELECT 1 FROM admins WHERE account_id=p_account AND revoked_at IS NULL AND expires_at>now());
$$;
CREATE FUNCTION make_device_code(p_account uuid,p_hash bytea) RETURNS timestamptz LANGUAGE plpgsql AS $$
DECLARE until timestamptz;
BEGIN
 IF NOT drives_only(p_account) THEN RAISE EXCEPTION 'not a driver' USING ERRCODE='42501'; END IF;
 -- The newest code is the only one, and codes nobody used do not pile up.
 DELETE FROM device_codes WHERE account_id=p_account OR expires_at<now();
 INSERT INTO device_codes(token_hash,account_id,expires_at) VALUES(p_hash,p_account,now()+interval '15 minutes') RETURNING expires_at INTO until;
 RETURN until;
END $$;
-- `p_old` is the session the joining phone had. It ends here, so one phone is never two people.
CREATE FUNCTION join_account(p_hash bytea,p_session bytea,p_old bytea,p_days integer) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE who uuid;
BEGIN
 DELETE FROM device_codes WHERE token_hash=p_hash AND expires_at>now() RETURNING account_id INTO who;
 IF who IS NULL OR NOT drives_only(who) THEN RAISE EXCEPTION 'code unavailable' USING ERRCODE='P0002'; END IF;
 IF (SELECT count(*) FROM customer_sessions WHERE account_id=who AND revoked_at IS NULL AND expires_at>now())>=10 THEN RAISE EXCEPTION 'too many' USING ERRCODE='54000'; END IF;
 UPDATE customer_sessions SET revoked_at=now() WHERE token_hash=p_old AND revoked_at IS NULL;
 INSERT INTO customer_sessions(token_hash,account_id,expires_at) VALUES(p_session,who,now()+make_interval(days=>p_days));
 RETURN who;
END $$;
DO $$ DECLARE f text; BEGIN
 FOREACH f IN ARRAY ARRAY['drives_only','make_device_code','join_account'] LOOP
  EXECUTE (SELECT string_agg(format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',oid::regprocedure),';') FROM pg_proc WHERE proname=f AND pronamespace=current_schema()::regnamespace);
 END LOOP;
END $$;
COMMIT;
