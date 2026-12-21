BEGIN;
ALTER TABLE roadside_change_orders ADD COLUMN sealed boolean NOT NULL DEFAULT false;
-- Existing proposals remain unsealed until independently reviewed.
DROP TRIGGER change_order_immutable ON roadside_change_orders;
CREATE FUNCTION guard_change_header() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
 IF NOT OLD.sealed AND NEW.sealed AND (to_jsonb(NEW)-'sealed')=(to_jsonb(OLD)-'sealed') THEN RETURN NEW; END IF;
 END IF;
 RAISE EXCEPTION 'change header immutable';
END $$;
CREATE TRIGGER change_order_immutable BEFORE UPDATE OR DELETE ON roadside_change_orders FOR EACH ROW EXECUTE FUNCTION guard_change_header();
CREATE FUNCTION guard_change_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE locked boolean;
BEGIN
 SELECT sealed INTO locked FROM roadside_change_orders WHERE id=NEW.change_id FOR UPDATE;
 IF locked IS DISTINCT FROM false THEN RAISE EXCEPTION 'change lines sealed' USING ERRCODE='40001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER change_line_insert_guard BEFORE INSERT ON roadside_change_lines FOR EACH ROW EXECUTE FUNCTION guard_change_line_insert();
CREATE FUNCTION seal_roadside_change(p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE c roadside_change_orders%ROWTYPE; total numeric;
BEGIN
 SELECT * INTO c FROM roadside_change_orders WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'change missing' USING ERRCODE='P0002'; END IF;
 SELECT sum(quantity::numeric*unit_minor) INTO total FROM roadside_change_lines WHERE change_id=p_id;
 IF total IS DISTINCT FROM c.amount_minor::numeric THEN RAISE EXCEPTION 'line total conflict' USING ERRCODE='40001'; END IF;
 IF NOT c.sealed THEN UPDATE roadside_change_orders SET sealed=true WHERE id=p_id; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION seal_roadside_change(uuid) FROM PUBLIC;
CREATE FUNCTION require_change_sealed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM roadside_change_orders WHERE id=NEW.id AND sealed) THEN RAISE EXCEPTION 'unsealed change'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER change_requires_seal AFTER INSERT ON roadside_change_orders DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_change_sealed();
CREATE FUNCTION require_sealed_change_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM roadside_change_orders WHERE id=NEW.change_id AND sealed) THEN RAISE EXCEPTION 'unsealed change' USING ERRCODE='40001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER change_decision_seal_guard BEFORE INSERT ON roadside_change_decisions FOR EACH ROW EXECUTE FUNCTION require_sealed_change_decision();
COMMIT;
