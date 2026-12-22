BEGIN;
-- The supplier names the delivery fee when confirming, and the buyer agrees to the whole amount before anything ships.
ALTER TABLE organizations ADD COLUMN phone text CHECK(phone ~ '^\+961[0-9]{7,8}$');
ALTER TABLE cod_orders
 ADD COLUMN delivery_minor bigint CHECK(delivery_minor BETWEEN 0 AND 50000),
 ADD COLUMN agreed_at timestamptz CHECK(agreed_at IS NULL OR confirmed_at IS NOT NULL),
 ADD COLUMN variant_id uuid REFERENCES vehicle_variants(id);
-- Orders confirmed under the old rules were settled by phone; they go on as they were.
UPDATE cod_orders SET agreed_at=confirmed_at WHERE confirmed_at IS NOT NULL;
ALTER TABLE cod_order_events DROP CONSTRAINT cod_order_events_step_check;
ALTER TABLE cod_order_events ADD CONSTRAINT cod_order_events_step_check
 CHECK(step IN ('placed','confirmed','agreed','shipped','delivered','declined','cancelled'));

-- True, and held true until the transaction ends, when the account may act for the supplier.
CREATE FUNCTION acts_for_supplier(p_actor uuid,p_org uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM memberships m JOIN accounts a ON a.id=m.account_id JOIN organizations o ON o.id=m.organization_id WHERE m.account_id=p_actor AND m.organization_id=p_org AND m.role='supplier' AND a.status='active' AND o.status='active' FOR SHARE OF m,a,o;
 RETURN FOUND;
END $$;

-- The same order, plus the car it is for, so the supplier can check the fit before confirming.
CREATE FUNCTION place_cod_order(p_buyer uuid,p_request uuid,p_offer uuid,p_qty bigint,p_version integer,p_order uuid,p_reservation uuid,p_event uuid,p_name text,p_phone text,p_governorate text,p_address text,p_note text,p_variant uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE ord uuid;
BEGIN
 ord:=place_cod_order(p_buyer,p_request,p_offer,p_qty,p_version,p_order,p_reservation,p_event,p_name,p_phone,p_governorate,p_address,p_note);
 UPDATE cod_orders SET variant_id=p_variant WHERE order_id=ord AND ord=p_order AND p_variant IS NOT NULL;
 RETURN ord;
END $$;

CREATE FUNCTION confirm_cod_order(p_actor uuid,p_order uuid,p_version bigint,p_delivery bigint) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; c cod_orders%ROWTYPE;
BEGIN
 IF p_delivery IS NULL OR p_delivery NOT BETWEEN 0 AND 50000 THEN RAISE EXCEPTION 'invalid delivery fee' USING ERRCODE='22023'; END IF;
 SELECT * INTO v FROM orders WHERE id=p_order FOR UPDATE;
 SELECT * INTO c FROM cod_orders WHERE order_id=p_order FOR UPDATE;
 IF NOT FOUND OR NOT acts_for_supplier(p_actor,c.organization_id) THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF p_version IS NULL OR v.version<>p_version THEN RAISE EXCEPTION 'stale order' USING ERRCODE='40001'; END IF;
 -- The fee can be corrected until the buyer has agreed to it.
 IF v.state<>'processing' OR c.agreed_at IS NOT NULL THEN RAISE EXCEPTION 'invalid step' USING ERRCODE='40001'; END IF;
 IF (SELECT phone FROM organizations WHERE id=c.organization_id) IS NULL THEN RAISE EXCEPTION 'supplier phone missing' USING ERRCODE='AP001'; END IF;
 UPDATE cod_orders SET confirmed_at=now(),delivery_minor=p_delivery,agreed_at=CASE WHEN p_delivery=0 THEN now() END WHERE order_id=p_order;
 UPDATE orders SET version=version+1 WHERE id=p_order;
 INSERT INTO cod_order_events(order_id,version,step,actor_id) VALUES(p_order,v.version+1,'confirmed',p_actor);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),p_order,'order.cod_confirmed',jsonb_build_object('orderId',p_order));
 RETURN v.version+1;
END $$;

CREATE FUNCTION agree_cod_order(p_buyer uuid,p_order uuid,p_version bigint) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; c cod_orders%ROWTYPE;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO v FROM orders WHERE id=p_order AND buyer_id=p_buyer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 SELECT * INTO c FROM cod_orders WHERE order_id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF c.agreed_at IS NOT NULL AND v.state<>'cancelled' THEN RETURN v.version; END IF;
 -- The version pins the amount: a fee changed a moment ago has to be seen before it is agreed to.
 IF v.state<>'processing' OR c.confirmed_at IS NULL OR p_version IS NULL OR v.version<>p_version THEN RAISE EXCEPTION 'stale order' USING ERRCODE='40001'; END IF;
 UPDATE cod_orders SET agreed_at=now() WHERE order_id=p_order;
 UPDATE orders SET version=version+1 WHERE id=p_order;
 INSERT INTO cod_order_events(order_id,version,step,actor_id) VALUES(p_order,v.version+1,'agreed',p_buyer);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),p_order,'order.cod_agreed',jsonb_build_object('orderId',p_order));
 RETURN v.version+1;
END $$;

CREATE OR REPLACE FUNCTION cancel_cod_order(p_buyer uuid,p_order uuid) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; c cod_orders%ROWTYPE;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO v FROM orders WHERE id=p_order AND buyer_id=p_buyer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 SELECT * INTO c FROM cod_orders WHERE order_id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF v.state='cancelled' THEN RETURN false; END IF;
 IF v.state<>'processing' OR c.agreed_at IS NOT NULL THEN RAISE EXCEPTION 'already agreed' USING ERRCODE='40001'; END IF;
 PERFORM settle_cod_reservation(p_order,false);
 UPDATE orders SET state='cancelled',version=version+1 WHERE id=p_order;
 INSERT INTO cod_order_events(order_id,version,step,actor_id) VALUES(p_order,v.version+1,'cancelled',p_buyer);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),p_order,'order.cancelled',jsonb_build_object('orderId',p_order));
 RETURN true;
END $$;

-- Everything after confirmation. Confirming needs a fee, so it has its own function.
CREATE OR REPLACE FUNCTION advance_cod_order(p_actor uuid,p_order uuid,p_version bigint,p_step text) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; c cod_orders%ROWTYPE; next_state text;
BEGIN
 SELECT * INTO v FROM orders WHERE id=p_order FOR UPDATE;
 SELECT * INTO c FROM cod_orders WHERE order_id=p_order FOR UPDATE;
 -- Same answer as a missing order: do not reveal other suppliers' orders.
 IF NOT FOUND OR NOT acts_for_supplier(p_actor,c.organization_id) THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF p_version IS NULL OR v.version<>p_version THEN RAISE EXCEPTION 'stale order' USING ERRCODE='40001'; END IF;
 next_state:=CASE
  WHEN p_step='shipped' AND v.state='processing' AND c.agreed_at IS NOT NULL THEN 'shipped'
  WHEN p_step='delivered' AND v.state='shipped' THEN 'delivered'
  WHEN p_step='declined' AND v.state IN ('processing','shipped') THEN 'cancelled' END;
 IF next_state IS NULL THEN RAISE EXCEPTION 'invalid step' USING ERRCODE='40001'; END IF;
 IF p_step='delivered' THEN PERFORM settle_cod_reservation(p_order,true); END IF;
 IF p_step='declined' THEN PERFORM settle_cod_reservation(p_order,false); END IF;
 UPDATE orders SET state=next_state,version=version+1 WHERE id=p_order;
 INSERT INTO cod_order_events(order_id,version,step,actor_id) VALUES(p_order,v.version+1,p_step,p_actor);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),p_order,'order.cod_'||p_step,jsonb_build_object('orderId',p_order));
 RETURN v.version+1;
END $$;

-- Paused offers come back; withdrawn ones do not.
ALTER TABLE supplier_offers DROP CONSTRAINT supplier_offers_status_check;
ALTER TABLE supplier_offers ADD CONSTRAINT supplier_offers_status_check CHECK(status IN ('draft','active','paused','withdrawn'));
CREATE INDEX supplier_offers_owner ON supplier_offers(organization_id,part_id);
CREATE OR REPLACE FUNCTION change_offer_status(p_actor uuid,p_org uuid,p_offer uuid,p_version integer,p_next text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v supplier_offers%ROWTYPE;
BEGIN
 IF NOT acts_for_supplier(p_actor,p_org) THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer AND organization_id=p_org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF p_version IS NULL OR v.version<>p_version OR p_next IS NULL OR NOT ((v.status IN ('draft','paused') AND p_next IN ('active','withdrawn')) OR (v.status='active' AND p_next IN ('paused','withdrawn'))) THEN RAISE EXCEPTION 'status conflict' USING ERRCODE='40001'; END IF;
 UPDATE supplier_offers SET status=p_next,version=version+1,updated_at=now() WHERE id=p_offer;
 INSERT INTO offer_status_events(offer_id,version,actor_id,previous_status,next_status) VALUES(p_offer,v.version+1,p_actor,v.status,p_next);
 RETURN v.version+1;
END $$;

-- NULL for parts from the catalogue itself; otherwise the supplier who typed the part in, not yet reviewed.
ALTER TABLE parts ADD COLUMN added_by uuid REFERENCES organizations(id);
-- What a supplier says their part fits. Kept apart from fitment_evidence, which only holds reviewed sources.
CREATE TABLE supplier_fitment(
 organization_id uuid NOT NULL REFERENCES organizations(id),
 part_id uuid NOT NULL REFERENCES parts(id),
 variant_id uuid NOT NULL REFERENCES vehicle_variants(id),
 actor_id uuid NOT NULL REFERENCES accounts(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,part_id,variant_id)
);
CREATE INDEX supplier_fitment_lookup ON supplier_fitment(part_id,variant_id);

-- Internal: the caller has checked the actor.
CREATE FUNCTION state_supplier_fitment(p_actor uuid,p_org uuid,p_part uuid,p_variants uuid[]) RETURNS void LANGUAGE sql AS $$
 DELETE FROM supplier_fitment WHERE organization_id=p_org AND part_id=p_part AND NOT variant_id=ANY(p_variants);
 INSERT INTO supplier_fitment(organization_id,part_id,variant_id,actor_id) SELECT p_org,p_part,x,p_actor FROM unnest(p_variants) x ON CONFLICT DO NOTHING;
$$;

-- Lists a part for sale in one step: a catalogue part (p_part), or one described by the supplier.
CREATE FUNCTION publish_supplier_offer(p_id uuid,p_actor uuid,p_org uuid,p_part uuid,p_kind text,p_maker text,p_number text,p_description text,p_condition text,p_price bigint,p_stock bigint,p_variants uuid[]) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE part uuid:=p_part; maker uuid; twin uuid; plain text:=regexp_replace(upper(p_number),'[^A-Z0-9]','','g');
BEGIN
 IF NOT acts_for_supplier(p_actor,p_org) THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 IF p_price IS NULL OR p_price<1 OR p_stock IS NULL OR p_stock<0 OR p_variants IS NULL THEN RAISE EXCEPTION 'invalid offer' USING ERRCODE='22023'; END IF;
 IF part IS NULL THEN
  IF coalesce(plain,'')='' OR p_kind IS NULL THEN RAISE EXCEPTION 'invalid part' USING ERRCODE='22023'; END IF;
  -- One at a time, so two suppliers adding the same part end up sharing it.
  PERFORM pg_advisory_xact_lock(hashtextextended('catalogue-add',0));
  SELECT id INTO maker FROM manufacturers WHERE lower(name)=lower(p_maker) ORDER BY id LIMIT 1;
  IF maker IS NULL THEN INSERT INTO manufacturers(id,name) VALUES(gen_random_uuid(),p_maker) RETURNING id INTO maker; END IF;
  SELECT id INTO part FROM parts WHERE manufacturer_id=maker AND regexp_replace(upper(part_number),'[^A-Z0-9]','','g')=plain ORDER BY id LIMIT 1;
  IF part IS NULL THEN
   INSERT INTO parts(id,manufacturer_id,part_number,description,kind,added_by) VALUES(gen_random_uuid(),maker,p_number,p_description,p_kind,p_org) RETURNING id INTO part;
  END IF;
  UPDATE parts SET kind=p_kind WHERE id=part AND kind IS NULL;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('offer:'||p_org||part,0));
 SELECT id INTO twin FROM supplier_offers WHERE organization_id=p_org AND part_id=part AND condition=p_condition AND status<>'withdrawn' LIMIT 1;
 IF twin IS NOT NULL THEN RAISE EXCEPTION 'already listed' USING ERRCODE='AP002',DETAIL=twin::text; END IF;
 PERFORM create_supplier_offer(p_id,p_actor,p_org,part,p_condition,'USD',p_price,p_stock);
 PERFORM change_offer_status(p_actor,p_org,p_id,0,'active');
 PERFORM state_supplier_fitment(p_actor,p_org,part,p_variants);
 RETURN p_id;
END $$;

-- p_seen is the stock the supplier was looking at. Without it, a sale made meanwhile would be written over.
CREATE FUNCTION save_supplier_offer(p_actor uuid,p_offer uuid,p_version integer,p_price bigint,p_stock bigint,p_seen bigint,p_variants uuid[]) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v supplier_offers%ROWTYPE; i inventory%ROWTYPE; saved integer;
BEGIN
 IF p_price IS NULL OR p_price<1 OR p_stock IS NULL OR p_stock<0 OR p_variants IS NULL THEN RAISE EXCEPTION 'invalid offer' USING ERRCODE='22023'; END IF;
 SELECT * INTO i FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer FOR UPDATE;
 IF NOT FOUND OR NOT acts_for_supplier(p_actor,v.organization_id) THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF v.version IS DISTINCT FROM p_version OR i.on_hand IS DISTINCT FROM p_seen OR v.status='withdrawn' THEN RAISE EXCEPTION 'offer changed' USING ERRCODE='40001'; END IF;
 IF p_stock<i.reserved THEN RAISE EXCEPTION 'stock is reserved' USING ERRCODE='AP003'; END IF;
 saved:=v.version;
 IF p_price<>v.unit_minor OR p_stock<>i.on_hand THEN saved:=revise_supplier_offer(p_actor,v.organization_id,p_offer,p_version,p_price,p_stock); END IF;
 PERFORM state_supplier_fitment(p_actor,v.organization_id,v.part_id,p_variants);
 RETURN saved;
END $$;

-- Browser notifications. The outbox stays the source; these rows only track who was told and what is left to try.
CREATE TABLE push_subscriptions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES accounts(id),
 endpoint text NOT NULL UNIQUE CHECK(length(endpoint)<=1000),
 p256dh text NOT NULL CHECK(p256dh ~ '^[A-Za-z0-9_-]{87}$'),
 auth text NOT NULL CHECK(auth ~ '^[A-Za-z0-9_-]{22}$'),
 lang text NOT NULL CHECK(lang IN ('ar','en')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_account ON push_subscriptions(account_id,created_at DESC);
CREATE TABLE push_deliveries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 subscription_id uuid NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
 notice text NOT NULL CHECK(notice IN ('hello','placed','agreed','cancelled','confirmed','shipped','declined')),
 order_id uuid REFERENCES cod_orders(order_id),
 created_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0,
 next_try_at timestamptz NOT NULL DEFAULT now(),
 sent_at timestamptz,
 failed_at timestamptz,
 CHECK((notice='hello')=(order_id IS NULL))
);
CREATE INDEX push_deliveries_due ON push_deliveries(next_try_at) WHERE sent_at IS NULL AND failed_at IS NULL;
CREATE INDEX push_deliveries_subscription ON push_deliveries(subscription_id);
CREATE INDEX outbox_recent ON outbox(created_at);

-- Turns fresh order events into one delivery per device. Safe to run from several processes at once.
CREATE FUNCTION queue_push(p_limit integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
 WITH fresh AS (
  SELECT o.id,o.aggregate_id,replace(replace(o.event_type,'order.cod_',''),'order.','') AS notice FROM outbox o
  WHERE o.event_type IN ('order.cod_placed','order.cod_agreed','order.cancelled','order.cod_confirmed','order.cod_shipped','order.cod_declined')
   AND o.created_at>now()-interval '1 day'
   AND NOT EXISTS(SELECT 1 FROM processed_events p WHERE p.consumer='push' AND p.event_id=o.id)
  ORDER BY o.created_at,o.id LIMIT p_limit FOR UPDATE SKIP LOCKED
 ),mine AS (
  INSERT INTO processed_events(consumer,event_id) SELECT 'push',id FROM fresh ON CONFLICT DO NOTHING RETURNING event_id
 ),told AS (
  SELECT f.notice,f.aggregate_id AS order_id,b.buyer_id AS account_id FROM fresh f JOIN mine ON mine.event_id=f.id JOIN cod_orders c ON c.order_id=f.aggregate_id JOIN orders b ON b.id=c.order_id
   WHERE f.notice IN ('confirmed','shipped','declined')
  UNION
  SELECT f.notice,f.aggregate_id,m.account_id FROM fresh f JOIN mine ON mine.event_id=f.id JOIN cod_orders c ON c.order_id=f.aggregate_id JOIN memberships m ON m.organization_id=c.organization_id AND m.role='supplier'
   WHERE f.notice IN ('placed','agreed','cancelled')
 )
 INSERT INTO push_deliveries(subscription_id,notice,order_id) SELECT s.id,told.notice,told.order_id FROM told JOIN push_subscriptions s ON s.account_id=told.account_id;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;

-- Hands out what is due. The next try is booked before sending, so a crash delays a notice but never loses it:
-- after 30 seconds, 2, 8 and 32 minutes, then hourly, for a day.
CREATE FUNCTION take_push(p_limit integer) RETURNS SETOF push_deliveries LANGUAGE sql AS $$
 UPDATE push_deliveries SET failed_at=now() WHERE sent_at IS NULL AND failed_at IS NULL AND next_try_at<=now() AND created_at<=now()-interval '1 day';
 UPDATE push_deliveries d SET attempts=d.attempts+1,next_try_at=now()+least(interval '30 seconds'*power(4,least(d.attempts,6)),interval '1 hour')
 WHERE d.id IN (SELECT id FROM push_deliveries WHERE sent_at IS NULL AND failed_at IS NULL AND next_try_at<=now() ORDER BY next_try_at,id LIMIT p_limit FOR UPDATE SKIP LOCKED)
 RETURNING d.*;
$$;

DO $$ DECLARE f text; BEGIN
 FOREACH f IN ARRAY ARRAY['acts_for_supplier','place_cod_order','confirm_cod_order','agree_cod_order','state_supplier_fitment','publish_supplier_offer','save_supplier_offer','queue_push','take_push'] LOOP
  EXECUTE (SELECT string_agg(format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',oid::regprocedure),';') FROM pg_proc WHERE proname=f AND pronamespace=current_schema()::regnamespace);
 END LOOP;
END $$;
COMMIT;
