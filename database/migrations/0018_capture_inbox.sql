BEGIN;
CREATE TABLE capture_inbox(
 provider text NOT NULL,
 external_id text NOT NULL,
 reference text NOT NULL,
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 payload_digest text NOT NULL CHECK(payload_digest ~ '^[0-9a-f]{64}$'),
 received_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(provider,external_id)
);
CREATE FUNCTION record_verified_capture(p_provider text,p_event text,p_reference text,p_currency text,p_amount bigint,p_digest text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE v capture_inbox%ROWTYPE;
BEGIN
 IF p_provider IS NULL OR length(trim(p_provider))=0 OR length(p_provider)>256 OR p_event IS NULL OR length(trim(p_event))=0 OR length(p_event)>256 OR p_reference IS NULL OR length(trim(p_reference))=0 OR length(p_reference)>256 THEN RAISE EXCEPTION 'invalid event identity' USING ERRCODE='22023'; END IF;
 INSERT INTO capture_inbox(provider,external_id,reference,currency,amount_minor,payload_digest) VALUES(p_provider,p_event,p_reference,p_currency,p_amount,p_digest) ON CONFLICT(provider,external_id) DO NOTHING;
 IF FOUND THEN RETURN true; END IF;
 SELECT * INTO v FROM capture_inbox WHERE provider=p_provider AND external_id=p_event;
 IF ROW(v.reference,v.currency,v.amount_minor,v.payload_digest) IS DISTINCT FROM ROW(p_reference,p_currency,p_amount,p_digest) THEN RAISE EXCEPTION 'capture replay conflict' USING ERRCODE='23505'; END IF;
 RETURN false;
END $$;
REVOKE EXECUTE ON FUNCTION record_verified_capture(text,text,text,text,bigint,text) FROM PUBLIC;
COMMIT;
