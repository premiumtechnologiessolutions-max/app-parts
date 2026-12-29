BEGIN;
-- A delivery establishes the expected amount. Only a referenced external receipt
-- establishes collection. These records neither move money nor post to the bank ledger.
CREATE UNIQUE INDEX one_cod_delivery ON cod_order_events(order_id) WHERE step='delivered';
CREATE INDEX cod_delivery_period ON cod_order_events(created_at DESC,order_id) WHERE step='delivered';
CREATE VIEW cod_deliveries WITH (security_invoker=true) AS
 SELECT c.order_id,c.organization_id,e.created_at AS delivered_at,
 (SELECT sum(l.unit_minor*l.quantity)::bigint FROM order_lines l WHERE l.order_id=c.order_id)
   +coalesce(c.delivery_minor,0) AS expected
 FROM cod_orders c JOIN orders o ON o.id=c.order_id
 JOIN cod_order_events e ON e.order_id=c.order_id AND e.step='delivered'
 WHERE o.state='delivered' AND o.currency='USD';
CREATE TABLE cod_receipts(
 order_id uuid NOT NULL REFERENCES cod_orders(order_id),
 revision integer NOT NULL CHECK(revision>0),
 kind text NOT NULL CHECK(kind IN ('receipt','refund')),
 amount bigint NOT NULL CHECK(amount>0),
 proof text NOT NULL UNIQUE CHECK(proof ~ '^[A-Z][A-Z0-9_./-]{2,63}$'),
 reverses integer CHECK(reverses>0 AND reverses<revision),
 actor_id uuid NOT NULL REFERENCES admins(account_id),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(order_id,revision),
 UNIQUE(order_id,reverses),
 FOREIGN KEY(order_id,reverses) REFERENCES cod_receipts(order_id,revision)
);
CREATE TRIGGER immutable_receipts BEFORE UPDATE OR DELETE OR TRUNCATE ON cod_receipts
 FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

CREATE VIEW cod_balances WITH (security_invoker=true) AS
 SELECT d.*,b.revision,b.received,b.refunded,d.expected-b.received AS outstanding,
 b.received-b.refunded AS net
 FROM cod_deliveries d CROSS JOIN LATERAL (
  SELECT coalesce(max(revision),0) AS revision,
  coalesce(sum(CASE WHEN reverses IS NULL THEN amount ELSE -amount END) FILTER(WHERE kind='receipt'),0)::bigint AS received,
  coalesce(sum(CASE WHEN reverses IS NULL THEN amount ELSE -amount END) FILTER(WHERE kind='refund'),0)::bigint AS refunded
  FROM cod_receipts WHERE order_id=d.order_id
 ) b;

CREATE FUNCTION check_cod_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(NEW.actor_id); balance cod_balances%ROWTYPE; buyer uuid; delta bigint;
BEGIN
 SELECT buyer_id INTO STRICT buyer FROM orders WHERE id=NEW.order_id FOR NO KEY UPDATE;
 SELECT * INTO STRICT balance FROM cod_balances WHERE order_id=NEW.order_id;
 IF buyer=NEW.actor_id OR EXISTS(SELECT 1 FROM memberships WHERE account_id=NEW.actor_id AND organization_id=balance.organization_id)
 THEN RAISE EXCEPTION 'conflict of interest' USING ERRCODE='42501'; END IF;
 IF NEW.revision<>balance.revision+1 THEN RAISE EXCEPTION 'stale receipt' USING ERRCODE='40001'; END IF;
 IF NEW.reverses IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM cod_receipts WHERE order_id=NEW.order_id AND revision=NEW.reverses
  AND kind=NEW.kind AND amount=NEW.amount AND reverses IS NULL
 ) THEN RAISE EXCEPTION 'invalid correction' USING ERRCODE='22023'; END IF;
 IF NEW.kind='refund' AND NEW.reverses IS NULL AND NOT EXISTS(
  SELECT 1 FROM order_cases x JOIN case_steps s ON s.case_id=x.id WHERE x.order_id=NEW.order_id
  AND x.kind='return' AND s.stage='closed' AND s.outcome='resolved' AND s.actor_id<>NEW.actor_id
 ) THEN RAISE EXCEPTION 'independent return decision required' USING ERRCODE='22023'; END IF;
 delta:=CASE WHEN NEW.reverses IS NULL THEN NEW.amount ELSE -NEW.amount END;
 IF NEW.kind='receipt' THEN balance.received:=balance.received+delta;
 ELSE balance.refunded:=balance.refunded+delta; END IF;
 IF balance.refunded<0 OR balance.refunded>balance.received OR balance.received>balance.expected
 THEN RAISE EXCEPTION 'invalid amount' USING ERRCODE='22023'; END IF;
 PERFORM log_admin(NEW.actor_id,who,'owner_'||NEW.kind,NEW.order_id,
  jsonb_build_object('amount',NEW.amount,'revision',NEW.revision,'reverses',NEW.reverses));
 RETURN NEW;
END $$;
CREATE TRIGGER validate_receipt BEFORE INSERT ON cod_receipts FOR EACH ROW EXECUTE FUNCTION check_cod_receipt();
COMMIT;
