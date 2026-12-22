BEGIN;
-- Cash on delivery. orders.state stays the single source of truth:
-- processing (placed, then confirmed_at set) -> shipped -> delivered, or cancelled.
CREATE TABLE cod_orders(
 order_id uuid PRIMARY KEY REFERENCES orders(id),
 organization_id uuid NOT NULL REFERENCES organizations(id),
 full_name text NOT NULL CHECK(length(trim(full_name)) BETWEEN 2 AND 80),
 phone text NOT NULL CHECK(phone ~ '^\+961[0-9]{7,8}$'),
 governorate text NOT NULL CHECK(governorate IN ('beirut','mount_lebanon','keserwan_jbeil','north','akkar','bekaa','baalbek_hermel','south','nabatieh')),
 address text NOT NULL CHECK(length(trim(address)) BETWEEN 5 AND 300),
 note text CHECK(length(note)<=500),
 placed_at timestamptz NOT NULL DEFAULT now(),
 confirmed_at timestamptz
);
CREATE INDEX cod_orders_supplier ON cod_orders(organization_id,placed_at DESC,order_id DESC);
CREATE INDEX cod_orders_phone ON cod_orders(phone);
CREATE TABLE cod_order_events(
 order_id uuid NOT NULL REFERENCES cod_orders(order_id),
 version bigint NOT NULL,
 step text NOT NULL CHECK(step IN ('placed','confirmed','shipped','delivered','declined','cancelled')),
 actor_id uuid NOT NULL REFERENCES accounts(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(order_id,version)
);

CREATE FUNCTION place_cod_order(p_buyer uuid,p_request uuid,p_offer uuid,p_qty bigint,p_version integer,p_order uuid,p_reservation uuid,p_event uuid,p_name text,p_phone text,p_governorate text,p_address text,p_note text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE ord uuid; v orders%ROWTYPE; supplier uuid; res uuid;
BEGIN
 -- Serialises one buyer and one phone so the open-order limit cannot be raced.
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('cod-phone:'||p_phone,0));
 ord:=checkout_single_offer(p_buyer,p_request,p_offer,p_qty,p_version,p_order,p_reservation,p_event);
 IF EXISTS(SELECT 1 FROM cod_orders WHERE order_id=ord) THEN RETURN ord; END IF;
 IF (SELECT count(*) FROM cod_orders c JOIN orders o ON o.id=c.order_id WHERE (o.buyer_id=p_buyer OR c.phone=p_phone) AND o.state='processing' AND c.confirmed_at IS NULL)>=5 THEN
  RAISE EXCEPTION 'too many unconfirmed orders' USING ERRCODE='54000';
 END IF;
 SELECT * INTO v FROM orders WHERE id=ord FOR UPDATE;
 IF v.state<>'pending_payment' THEN RAISE EXCEPTION 'order conflict' USING ERRCODE='40001'; END IF;
 SELECT ir.id,so.organization_id INTO res,supplier FROM order_lines l JOIN inventory_reservations ir ON ir.id=l.reservation_id JOIN supplier_offers so ON so.id=ir.offer_id WHERE l.order_id=ord FOR UPDATE OF ir;
 UPDATE inventory_reservations SET expires_at=clock_timestamp()+interval '14 days' WHERE id=res AND state='active' AND expires_at>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'reservation expired' USING ERRCODE='40001'; END IF;
 UPDATE orders SET state='processing',version=version+1 WHERE id=ord;
 INSERT INTO cod_orders(order_id,organization_id,full_name,phone,governorate,address,note) VALUES(ord,supplier,p_name,p_phone,p_governorate,p_address,p_note);
 INSERT INTO cod_order_events(order_id,version,step,actor_id) VALUES(ord,v.version+1,'placed',p_buyer);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),ord,'order.cod_placed',jsonb_build_object('orderId',ord));
 RETURN ord;
END $$;

-- Internal: releases or consumes the single reservation behind a COD order.
CREATE FUNCTION settle_cod_reservation(p_order uuid,p_consume boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE r uuid;
BEGIN
 SELECT ir.id INTO STRICT r FROM order_lines l JOIN inventory_reservations ir ON ir.id=l.reservation_id WHERE l.order_id=p_order FOR UPDATE OF ir;
 -- A courier may arrive after the hold lapsed; the units never left the reservation.
 IF p_consume THEN UPDATE inventory_reservations SET expires_at=clock_timestamp()+interval '1 minute' WHERE id=r AND state='active'; END IF;
 PERFORM settle_reservation(r,p_consume);
END $$;

CREATE FUNCTION cancel_cod_order(p_buyer uuid,p_order uuid) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; c cod_orders%ROWTYPE;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO v FROM orders WHERE id=p_order AND buyer_id=p_buyer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 SELECT * INTO c FROM cod_orders WHERE order_id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF v.state='cancelled' THEN RETURN false; END IF;
 IF v.state<>'processing' OR c.confirmed_at IS NOT NULL THEN RAISE EXCEPTION 'already confirmed' USING ERRCODE='40001'; END IF;
 PERFORM settle_cod_reservation(p_order,false);
 UPDATE orders SET state='cancelled',version=version+1 WHERE id=p_order;
 INSERT INTO cod_order_events(order_id,version,step,actor_id) VALUES(p_order,v.version+1,'cancelled',p_buyer);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),p_order,'order.cancelled',jsonb_build_object('orderId',p_order));
 RETURN true;
END $$;

CREATE FUNCTION advance_cod_order(p_actor uuid,p_order uuid,p_version bigint,p_step text) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; c cod_orders%ROWTYPE; next_state text;
BEGIN
 SELECT * INTO v FROM orders WHERE id=p_order FOR UPDATE;
 SELECT * INTO c FROM cod_orders WHERE order_id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM memberships m JOIN accounts a ON a.id=m.account_id JOIN organizations o ON o.id=m.organization_id WHERE m.account_id=p_actor AND m.organization_id=c.organization_id AND m.role='supplier' AND a.status='active' AND o.status='active' FOR SHARE OF m,a,o;
 -- Same answer as a missing order: do not reveal other suppliers' orders.
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF p_version IS NULL OR v.version<>p_version THEN RAISE EXCEPTION 'stale order' USING ERRCODE='40001'; END IF;
 next_state:=CASE
  WHEN p_step='confirmed' AND v.state='processing' AND c.confirmed_at IS NULL THEN 'processing'
  WHEN p_step='shipped' AND v.state='processing' AND c.confirmed_at IS NOT NULL THEN 'shipped'
  WHEN p_step='delivered' AND v.state='shipped' THEN 'delivered'
  WHEN p_step='declined' AND v.state IN ('processing','shipped') THEN 'cancelled' END;
 IF next_state IS NULL THEN RAISE EXCEPTION 'invalid step' USING ERRCODE='40001'; END IF;
 IF p_step='confirmed' THEN UPDATE cod_orders SET confirmed_at=now() WHERE order_id=p_order; END IF;
 IF p_step='delivered' THEN PERFORM settle_cod_reservation(p_order,true); END IF;
 IF p_step='declined' THEN PERFORM settle_cod_reservation(p_order,false); END IF;
 UPDATE orders SET state=next_state,version=version+1 WHERE id=p_order;
 INSERT INTO cod_order_events(order_id,version,step,actor_id) VALUES(p_order,v.version+1,p_step,p_actor);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),p_order,'order.cod_'||p_step,jsonb_build_object('orderId',p_order));
 RETURN v.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION place_cod_order(uuid,uuid,uuid,bigint,integer,uuid,uuid,uuid,text,text,text,text,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION settle_cod_reservation(uuid,boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION cancel_cod_order(uuid,uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION advance_cod_order(uuid,uuid,bigint,text) FROM PUBLIC;
COMMIT;
