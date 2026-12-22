BEGIN;
-- Measured with 40,000 parts, 120,000 offers and 50,000 cars. docs/ARCHITECTURE.md has the numbers.
-- Part numbers and makers are found by any piece of them, which only a trigram index can answer without reading all.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX parts_number_pieces ON parts USING gin(lower(part_number) gin_trgm_ops) WHERE numbered;
CREATE INDEX parts_description_pieces ON parts USING gin(lower(description) gin_trgm_ops);
-- What can be sold right now, without reading the rows.
CREATE INDEX inventory_free ON inventory(offer_id) WHERE on_hand>reserved;
CREATE INDEX supplier_offers_on_sale ON supplier_offers(part_id,unit_minor) INCLUDE(id,organization_id,condition,currency) WHERE status='active';
-- What is known about one car.
CREATE INDEX fitment_by_car ON fitment_evidence(variant_id,status,part_id) WHERE active AND reviewed;

-- Errors on people's phones, which otherwise nobody hears of. Which error, on which screen of which release, and how
-- often: not who, and nothing they typed.
CREATE TABLE phone_errors(
 digest bytea PRIMARY KEY CHECK(octet_length(digest)=32),
 message text NOT NULL CHECK(length(message) BETWEEN 1 AND 300),
 place text NOT NULL CHECK(length(place) BETWEEN 1 AND 120),
 release text NOT NULL CHECK(release ~ '^[A-Za-z0-9_-]{1,40}$'),
 times integer NOT NULL DEFAULT 1 CHECK(times>0),
 first_at timestamptz NOT NULL DEFAULT now(),
 last_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX phone_errors_age ON phone_errors(last_at);
CREATE FUNCTION note_phone_error(p_digest bytea,p_message text,p_place text,p_release text) RETURNS void LANGUAGE sql AS $$
 DELETE FROM phone_errors WHERE last_at<now()-interval '30 days';
 INSERT INTO phone_errors(digest,message,place,release) SELECT p_digest,p_message,p_place,p_release WHERE (SELECT count(*) FROM phone_errors)<500 OR EXISTS(SELECT 1 FROM phone_errors WHERE digest=p_digest)
  ON CONFLICT(digest) DO UPDATE SET times=phone_errors.times+1,last_at=now();
$$;
CREATE FUNCTION settle_phone_error(p_actor uuid,p_digest bytea) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); said text;
BEGIN
 DELETE FROM phone_errors WHERE digest=p_digest RETURNING message INTO said;
 IF said IS NULL THEN RAISE EXCEPTION 'nothing to change' USING ERRCODE='40001'; END IF;
 PERFORM log_admin(p_actor,who,'error_settled',NULL,jsonb_build_object('name',left(said,80)));
END $$;
DO $$ DECLARE f text; BEGIN
 FOREACH f IN ARRAY ARRAY['note_phone_error','settle_phone_error'] LOOP
  EXECUTE (SELECT string_agg(format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',oid::regprocedure),';') FROM pg_proc WHERE proname=f AND pronamespace=current_schema()::regnamespace);
 END LOOP;
END $$;
COMMIT;
