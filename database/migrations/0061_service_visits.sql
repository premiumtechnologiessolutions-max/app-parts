BEGIN;
-- The operator verifies control, authority and consent separately from a directory phone check.
-- An updated listing always requires a new mandate. Only an operator may add or revoke it.
CREATE TABLE service_mandates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 place_id uuid NOT NULL REFERENCES service_places(id),
 organization_id uuid NOT NULL REFERENCES organizations(id),
 listing_checked_at timestamptz NOT NULL,
 approved_by uuid NOT NULL REFERENCES accounts(id),
 evidence_ref text NOT NULL CHECK(length(trim(evidence_ref)) BETWEEN 3 AND 100),
 approved_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL CHECK(expires_at>approved_at),
 revoked_at timestamptz
);
CREATE UNIQUE INDEX single_mandate ON service_mandates(place_id) WHERE revoked_at IS NULL;
CREATE TABLE service_visits(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 mandate_id uuid NOT NULL REFERENCES service_mandates(id),
 starts_at timestamptz NOT NULL,
 kind text NOT NULL CHECK(kind<>'tow'),
 state text NOT NULL DEFAULT 'available' CHECK(state IN ('available','requested','accepted','declined','cancelled','completed')),
 driver_id uuid REFERENCES accounts(id),
 changed_by uuid NOT NULL REFERENCES accounts(id),
 changed_at timestamptz NOT NULL DEFAULT now(),
 CHECK((state='available' AND driver_id IS NULL) OR state='cancelled' OR (state<>'available' AND driver_id IS NOT NULL))
);
CREATE UNIQUE INDEX one_visit_slot ON service_visits(mandate_id,starts_at) WHERE state NOT IN ('cancelled','declined');
CREATE UNIQUE INDEX one_driver_slot ON service_visits(driver_id,starts_at) WHERE state IN ('accepted','requested');
CREATE INDEX my_visits ON service_visits(driver_id,starts_at DESC) WHERE driver_id IS NOT NULL;
CREATE TABLE visit_history(
 visit_id uuid NOT NULL REFERENCES service_visits(id) ON DELETE CASCADE,
 state text NOT NULL, actor_id uuid NOT NULL REFERENCES accounts(id), happened_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(visit_id,state)
);
CREATE FUNCTION record_visit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.state<>'available' THEN RAISE EXCEPTION 'invalid initial state' USING ERRCODE='23514'; END IF;
 ELSIF NOT ((OLD.state='available' AND NEW.state IN ('requested','cancelled')) OR
            (OLD.state='requested' AND NEW.state IN ('accepted','declined','cancelled')) OR
            (OLD.state='accepted' AND NEW.state IN ('completed','cancelled'))) OR
            (OLD.driver_id IS NOT NULL AND NEW.driver_id IS DISTINCT FROM OLD.driver_id) THEN
   RAISE EXCEPTION 'invalid visit transition' USING ERRCODE='23514';
 END IF;
 INSERT INTO visit_history(visit_id,state,actor_id) VALUES(NEW.id,NEW.state,NEW.changed_by);
 RETURN NEW;
END $$;
CREATE TRIGGER track_visits AFTER INSERT OR UPDATE ON service_visits FOR EACH ROW EXECUTE FUNCTION record_visit();
COMMIT;
