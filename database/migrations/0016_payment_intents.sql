BEGIN;
CREATE TABLE payment_intents(
 id uuid PRIMARY KEY,
 order_id uuid NOT NULL UNIQUE REFERENCES orders(id),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 state text NOT NULL DEFAULT 'created' CHECK(state IN ('created','submitted','captured','failed','reconciliation_required')),
 provider text,
 provider_reference text,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(provider,provider_reference)
);
CREATE FUNCTION create_payment_intent(p_buyer uuid,p_order uuid,p_intent uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; existing uuid; total numeric;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO v FROM orders WHERE id=p_order AND buyer_id=p_buyer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF v.state<>'pending_payment' THEN RAISE EXCEPTION 'order conflict' USING ERRCODE='40001'; END IF;
 IF NOT EXISTS(SELECT 1 FROM order_lines WHERE order_id=p_order) OR EXISTS(SELECT 1 FROM order_lines l JOIN inventory_reservations r ON r.id=l.reservation_id WHERE l.order_id=p_order AND (r.state<>'active' OR r.expires_at<=clock_timestamp())) THEN RAISE EXCEPTION 'reservation unavailable' USING ERRCODE='40001'; END IF;
 SELECT id INTO existing FROM payment_intents WHERE order_id=p_order;
 IF FOUND THEN RETURN existing; END IF;
 SELECT sum(quantity::numeric*unit_minor::numeric) INTO total FROM order_lines WHERE order_id=p_order;
 IF total IS NULL OR total<=0 OR total>9223372036854775807 THEN RAISE EXCEPTION 'invalid total' USING ERRCODE='22023'; END IF;
 INSERT INTO payment_intents(id,order_id,currency,amount_minor) VALUES(p_intent,p_order,v.currency,total::bigint);
 RETURN p_intent;
END $$;
REVOKE EXECUTE ON FUNCTION create_payment_intent(uuid,uuid,uuid) FROM PUBLIC;
COMMIT;
