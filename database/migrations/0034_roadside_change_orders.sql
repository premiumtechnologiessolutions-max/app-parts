BEGIN;
CREATE TABLE roadside_change_orders(
 id uuid PRIMARY KEY,
 assignment_id uuid NOT NULL REFERENCES roadside_service_executions(assignment_id),
 assessment_id uuid NOT NULL REFERENCES roadside_assessments(id),
 created_by uuid NOT NULL REFERENCES accounts(id),
 currency text NOT NULL CHECK(currency IN ('USD','LBP')),
 scope text NOT NULL CHECK(length(trim(scope)) BETWEEN 1 AND 2000),
 amount_minor bigint NOT NULL CHECK(amount_minor>=0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 CHECK(expires_at>created_at)
);
CREATE TABLE roadside_change_decisions(
 change_id uuid PRIMARY KEY REFERENCES roadside_change_orders(id),
 customer_id uuid NOT NULL REFERENCES accounts(id),
 decision text NOT NULL CHECK(decision IN ('approved','declined')),
 decided_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION guard_roadside_change_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'change record immutable'; END $$;
CREATE TRIGGER change_order_immutable BEFORE UPDATE OR DELETE ON roadside_change_orders FOR EACH ROW EXECUTE FUNCTION guard_roadside_change_record();
CREATE TRIGGER change_decision_immutable BEFORE UPDATE OR DELETE ON roadside_change_decisions FOR EACH ROW EXECUTE FUNCTION guard_roadside_change_record();
CREATE INDEX roadside_changes_assignment ON roadside_change_orders(assignment_id,created_at,id);
COMMIT;
