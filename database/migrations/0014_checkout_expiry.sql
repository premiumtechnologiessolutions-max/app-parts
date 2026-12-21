BEGIN;
CREATE FUNCTION expire_pending_order(p_order uuid,p_event uuid) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; r inventory_reservations%ROWTYPE;
BEGIN
 SELECT * INTO v FROM orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND OR v.state<>'pending_payment' THEN RETURN false; END IF;
 IF (SELECT count(*) FROM order_lines WHERE order_id=p_order)<>1 THEN RAISE EXCEPTION 'single line order required'; END IF;
 SELECT ir.* INTO r FROM inventory_reservations ir JOIN order_lines ol ON ol.reservation_id=ir.id WHERE ol.order_id=p_order FOR UPDATE OF ir;
 IF NOT FOUND OR r.state<>'active' OR r.expires_at>clock_timestamp() THEN RETURN false; END IF;
 PERFORM settle_reservation(r.id,false);
 UPDATE orders SET state='cancelled',version=version+1 WHERE id=p_order;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,p_order,'order.expired',jsonb_build_object('orderId',p_order));
 RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION expire_pending_order(uuid,uuid) FROM PUBLIC;
COMMIT;
