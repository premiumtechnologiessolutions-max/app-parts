BEGIN;
CREATE FUNCTION cancel_pending_order(p_buyer uuid,p_order uuid,p_event uuid) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; r inventory_reservations%ROWTYPE;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO v FROM orders WHERE id=p_order AND buyer_id=p_buyer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF v.state='cancelled' THEN RETURN false; END IF;
 IF v.state<>'pending_payment' THEN RAISE EXCEPTION 'order conflict' USING ERRCODE='40001'; END IF;
 IF (SELECT count(*) FROM order_lines WHERE order_id=p_order)<>1 THEN RAISE EXCEPTION 'single line required'; END IF;
 SELECT ir.* INTO r FROM inventory_reservations ir JOIN order_lines l ON l.reservation_id=ir.id WHERE l.order_id=p_order FOR UPDATE OF ir;
 IF NOT FOUND OR r.state<>'active' THEN RAISE EXCEPTION 'reservation conflict' USING ERRCODE='40001'; END IF;
 PERFORM settle_reservation(r.id,false);
 UPDATE orders SET state='cancelled',version=version+1 WHERE id=p_order;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,p_order,'order.cancelled',jsonb_build_object('orderId',p_order));
 RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION cancel_pending_order(uuid,uuid,uuid) FROM PUBLIC;
COMMIT;
