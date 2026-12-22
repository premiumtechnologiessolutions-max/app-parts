BEGIN;
-- An order first writes checkout_requests, whose foreign key holds the offer's row FOR KEY SHARE. These four functions
-- then asked for that row FOR UPDATE, which waits for every KEY SHARE holder: two buyers of one offer, or a buyer
-- and its supplier, waited for each other until PostgreSQL cancelled one of them. FOR NO KEY UPDATE still lets in
-- one writer at a time and does not wait for foreign keys. Nothing here changes an offer's id, so it is enough.
-- Only that lock differs from the versions these replace. Lock an offer the same way in any new function.
CREATE OR REPLACE FUNCTION checkout_single_offer(p_buyer uuid,p_request uuid,p_offer uuid,p_qty bigint,p_version integer,p_order uuid,p_reservation uuid,p_event uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE existing checkout_requests%ROWTYPE; v supplier_offers%ROWTYPE; supplier uuid;
BEGIN
 IF p_qty IS NULL OR p_qty<1 OR p_qty>100 OR p_version IS NULL OR p_version<0 THEN RAISE EXCEPTION 'invalid checkout' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 INSERT INTO checkout_requests VALUES(p_buyer,p_request,p_offer,p_qty,p_version,p_order) ON CONFLICT(buyer_id,request_id) DO NOTHING;
 IF NOT FOUND THEN
 SELECT * INTO existing FROM checkout_requests WHERE buyer_id=p_buyer AND request_id=p_request;
 IF existing.offer_id<>p_offer OR existing.quantity<>p_qty OR existing.expected_version<>p_version THEN RAISE EXCEPTION 'idempotency conflict' USING ERRCODE='40001'; END IF;
 RETURN existing.order_id;
 END IF;
 SELECT organization_id INTO supplier FROM supplier_offers WHERE id=p_offer;
 PERFORM 1 FROM organizations WHERE id=supplier AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'offer unavailable' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer FOR NO KEY UPDATE;
 IF NOT FOUND OR v.status<>'active' OR v.version<>p_version THEN RAISE EXCEPTION 'offer changed' USING ERRCODE='40001'; END IF;
 IF NOT EXISTS(SELECT 1 FROM inventory WHERE offer_id=p_offer AND on_hand-reserved>=p_qty) THEN RAISE EXCEPTION 'stock unavailable' USING ERRCODE='40001'; END IF;
 PERFORM reserve_inventory(p_reservation,p_offer,p_buyer,p_qty,clock_timestamp()+interval '15 minutes');
 INSERT INTO orders(id,buyer_id,currency) VALUES(p_order,p_buyer,v.currency);
 INSERT INTO order_lines(order_id,line_no,reservation_id,quantity,unit_minor) VALUES(p_order,1,p_reservation,p_qty,v.unit_minor);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,p_order,'order.created',jsonb_build_object('orderId',p_order));
 RETURN p_order;
END $$;

CREATE OR REPLACE FUNCTION revise_supplier_offer(p_actor uuid,p_org uuid,p_offer uuid,p_version integer,p_price bigint,p_stock bigint) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v supplier_offers%ROWTYPE; i inventory%ROWTYPE;
BEGIN
 IF p_price IS NULL OR p_stock IS NULL OR p_version IS NULL OR p_price<0 OR p_stock<0 THEN RAISE EXCEPTION 'invalid revision' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM memberships m JOIN accounts a ON a.id=m.account_id JOIN organizations o ON o.id=m.organization_id WHERE m.account_id=p_actor AND m.organization_id=p_org AND m.role='supplier' AND a.status='active' AND o.status='active' FOR SHARE OF m,a,o;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO i FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer AND organization_id=p_org FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'offer not found' USING ERRCODE='P0002'; END IF;
 IF v.version<>p_version OR p_stock<i.reserved OR v.status='withdrawn' THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='40001'; END IF;
 UPDATE inventory SET on_hand=p_stock WHERE offer_id=p_offer;
 UPDATE supplier_offers SET unit_minor=p_price,version=version+1,updated_at=now() WHERE id=p_offer;
 INSERT INTO offer_revisions(offer_id,version,actor_id,old_price,new_price,old_stock,new_stock) VALUES(p_offer,v.version+1,p_actor,v.unit_minor,p_price,i.on_hand,p_stock);
 RETURN v.version+1;
END;
$$;

CREATE OR REPLACE FUNCTION change_offer_status(p_actor uuid,p_org uuid,p_offer uuid,p_version integer,p_next text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v supplier_offers%ROWTYPE;
BEGIN
 IF NOT acts_for_supplier(p_actor,p_org) THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer AND organization_id=p_org FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF p_version IS NULL OR v.version<>p_version OR p_next IS NULL OR NOT ((v.status IN ('draft','paused') AND p_next IN ('active','withdrawn')) OR (v.status='active' AND p_next IN ('paused','withdrawn'))) THEN RAISE EXCEPTION 'status conflict' USING ERRCODE='40001'; END IF;
 UPDATE supplier_offers SET status=p_next,version=version+1,updated_at=now() WHERE id=p_offer;
 INSERT INTO offer_status_events(offer_id,version,actor_id,previous_status,next_status) VALUES(p_offer,v.version+1,p_actor,v.status,p_next);
 RETURN v.version+1;
END $$;

CREATE OR REPLACE FUNCTION save_supplier_offer(p_actor uuid,p_offer uuid,p_version integer,p_price bigint,p_stock bigint,p_seen bigint,p_variants uuid[]) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v supplier_offers%ROWTYPE; i inventory%ROWTYPE; saved integer;
BEGIN
 IF p_price IS NULL OR p_price<1 OR p_stock IS NULL OR p_stock<0 OR p_variants IS NULL THEN RAISE EXCEPTION 'invalid offer' USING ERRCODE='22023'; END IF;
 SELECT * INTO i FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer FOR NO KEY UPDATE;
 IF NOT FOUND OR NOT acts_for_supplier(p_actor,v.organization_id) THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF v.version IS DISTINCT FROM p_version OR i.on_hand IS DISTINCT FROM p_seen OR v.status='withdrawn' THEN RAISE EXCEPTION 'offer changed' USING ERRCODE='40001'; END IF;
 IF p_stock<i.reserved THEN RAISE EXCEPTION 'stock is reserved' USING ERRCODE='AP003'; END IF;
 saved:=v.version;
 IF p_price<>v.unit_minor OR p_stock<>i.on_hand THEN saved:=revise_supplier_offer(p_actor,v.organization_id,p_offer,p_version,p_price,p_stock); END IF;
 PERFORM state_supplier_fitment(p_actor,v.organization_id,v.part_id,p_variants);
 RETURN saved;
END $$;
COMMIT;
