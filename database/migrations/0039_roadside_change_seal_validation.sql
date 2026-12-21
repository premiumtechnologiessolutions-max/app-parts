BEGIN;
CREATE OR REPLACE FUNCTION guard_change_header() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE total numeric;
BEGIN
 IF TG_OP='UPDATE' THEN
 IF NOT OLD.sealed AND NEW.sealed AND (to_jsonb(NEW)-'sealed')=(to_jsonb(OLD)-'sealed') THEN
 SELECT sum(quantity::numeric*unit_minor) INTO total FROM roadside_change_lines WHERE change_id=OLD.id;
 IF total IS DISTINCT FROM OLD.amount_minor::numeric THEN RAISE EXCEPTION 'line total conflict' USING ERRCODE='40001'; END IF;
 RETURN NEW;
 END IF;
 END IF;
 RAISE EXCEPTION 'change header immutable';
END $$;
CREATE FUNCTION guard_change_initial_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.sealed THEN RAISE EXCEPTION 'initially sealed proposal forbidden' USING ERRCODE='40001'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER change_initial_state_guard BEFORE INSERT ON roadside_change_orders FOR EACH ROW EXECUTE FUNCTION guard_change_initial_state();
COMMIT;
