BEGIN;
CREATE TABLE checkout_requests(buyer_id uuid NOT NULL REFERENCES accounts(id),request_id uuid NOT NULL,offer_id uuid NOT NULL REFERENCES supplier_offers(id),quantity bigint NOT NULL CHECK(quantity>0),expected_version integer NOT NULL,order_id uuid NOT NULL UNIQUE REFERENCES orders(id) DEFERRABLE INITIALLY DEFERRED,PRIMARY KEY(buyer_id,request_id));
CREATE FUNCTION checkout_single_offer(p_buyer uuid,p_request uuid,p_offer uuid,p_qty bigint,p_version integer,p_order uuid,p_reservation uuid,p_event uuid) RETURNS uuid LANGUAGE plpgsql AS $$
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
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer FOR UPDATE;
 IF NOT FOUND OR v.status<>'active' OR v.version<>p_version THEN RAISE EXCEPTION 'offer changed' USING ERRCODE='40001'; END IF;
 IF NOT EXISTS(SELECT 1 FROM inventory WHERE offer_id=p_offer AND on_hand-reserved>=p_qty) THEN RAISE EXCEPTION 'stock unavailable' USING ERRCODE='40001'; END IF;
 PERFORM reserve_inventory(p_reservation,p_offer,p_buyer,p_qty,clock_timestamp()+interval '15 minutes');
 INSERT INTO orders(id,buyer_id,currency) VALUES(p_order,p_buyer,v.currency);
 INSERT INTO order_lines(order_id,line_no,reservation_id,quantity,unit_minor) VALUES(p_order,1,p_reservation,p_qty,v.unit_minor);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,p_order,'order.created',jsonb_build_object('orderId',p_order));
 RETURN p_order;
END $$;
REVOKE EXECUTE ON FUNCTION checkout_single_offer(uuid,uuid,uuid,bigint,integer,uuid,uuid,uuid) FROM PUBLIC;
COMMIT;
