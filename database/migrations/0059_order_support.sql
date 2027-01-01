BEGIN;
-- Structured cases only. No copy of delivery details, no customer text in logs.
CREATE TABLE order_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES cod_orders(order_id),
 kind text NOT NULL CHECK(kind IN ('complaint','return','warranty')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,kind)
);
CREATE INDEX case_queue ON order_cases(created_at,id);
CREATE TABLE case_steps (
 case_id uuid NOT NULL REFERENCES order_cases(id),
 stage text NOT NULL CHECK(stage IN ('review','closed')),
 outcome text CHECK(outcome IN ('contact_supplier','outside_terms','resolved')),
 actor_id uuid NOT NULL REFERENCES admins(account_id),
 changed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(case_id,stage),
 CHECK((stage='closed')=(outcome IS NOT NULL))
);
CREATE TRIGGER keep_cases BEFORE UPDATE OR DELETE OR TRUNCATE ON order_cases FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER keep_steps BEFORE UPDATE OR DELETE OR TRUNCATE ON case_steps FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE FUNCTION check_case_step() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(NEW.actor_id); buyer uuid; seller uuid;
BEGIN
 SELECT o.buyer_id,c.organization_id INTO buyer,seller FROM order_cases x JOIN cod_orders c ON c.order_id=x.order_id JOIN orders o ON o.id=x.order_id WHERE x.id=NEW.case_id FOR UPDATE OF x;
 IF buyer IS NULL OR buyer=NEW.actor_id OR EXISTS(SELECT 1 FROM memberships WHERE organization_id=seller AND account_id=NEW.actor_id)
 THEN RAISE EXCEPTION 'case conflict' USING ERRCODE='42501'; END IF;
 IF NEW.stage='closed' AND NOT EXISTS(SELECT 1 FROM case_steps WHERE case_id=NEW.case_id AND stage='review') THEN
 RAISE EXCEPTION 'review required' USING ERRCODE='23514'; END IF;
 PERFORM log_admin(NEW.actor_id,who,'case_'||NEW.stage,NEW.case_id,jsonb_build_object('outcome',NEW.outcome));
 RETURN NEW;
END $$;
CREATE TRIGGER validate_case_step BEFORE INSERT ON case_steps FOR EACH ROW EXECUTE FUNCTION check_case_step();
COMMIT;
