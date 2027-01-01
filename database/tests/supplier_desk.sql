BEGIN;
INSERT INTO accounts(id) VALUES('48000000-0000-0000-0000-000000000001'),('48000000-0000-0000-0000-000000000002'),('48000000-0000-0000-0000-000000000003');
INSERT INTO organizations(id,name,status,phone) VALUES('48000000-0000-0000-0000-000000000010','Desk fixture','active','+9611234567');
INSERT INTO memberships VALUES('48000000-0000-0000-0000-000000000002','48000000-0000-0000-0000-000000000010','supplier');
INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market) VALUES('48000000-0000-0000-0000-000000000021','Desk','One',2010,'1.6','LB'),('48000000-0000-0000-0000-000000000022','Desk','One',2011,'1.6','LB');
DO $$
DECLARE buyer uuid:='48000000-0000-0000-0000-000000000001'; seller uuid:='48000000-0000-0000-0000-000000000002'; other uuid:='48000000-0000-0000-0000-000000000003';
 org uuid:='48000000-0000-0000-0000-000000000010'; c1 uuid:='48000000-0000-0000-0000-000000000021'; c2 uuid:='48000000-0000-0000-0000-000000000022';
 o uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); ord uuid; d text; v integer; phone_sub uuid; n integer;
BEGIN
 -- Adding a part
 BEGIN PERFORM publish_supplier_offer(gen_random_uuid(),other,org,NULL,'tyre','Desk maker','AB-12','Synthetic','new',1000,3,'{}'); RAISE EXCEPTION 'outsider listed a part'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM publish_supplier_offer(o,seller,org,NULL,'tyre','Desk maker','AB-12','Synthetic','new',1000,3,ARRAY[c1]);
 IF (SELECT (s.status,p.added_by=org) FROM supplier_offers s JOIN parts p ON p.id=s.part_id WHERE s.id=o) IS DISTINCT FROM ('active'::text,true) THEN RAISE EXCEPTION 'part not on sale, or not marked as the supplier''s'; END IF;
 BEGIN PERFORM publish_supplier_offer(gen_random_uuid(),seller,org,NULL,'tyre','DESK MAKER','ab 12','Synthetic','new',900,1,'{}'); RAISE EXCEPTION 'listed twice';
 EXCEPTION WHEN SQLSTATE 'AP002' THEN GET STACKED DIAGNOSTICS d=PG_EXCEPTION_DETAIL; IF d<>o::text THEN RAISE EXCEPTION 'wrong twin'; END IF; END;
 PERFORM publish_supplier_offer(u,seller,org,NULL,'tyre','desk maker','AB12','Synthetic','used',500,1,'{}');
 IF NOT EXISTS(SELECT FROM supplier_fitment WHERE organization_id=org AND variant_id=c1) THEN RAISE EXCEPTION 'second offer erased fitment'; END IF;
 IF (SELECT count(DISTINCT part_id) FROM supplier_offers WHERE id IN (o,u))<>1 THEN RAISE EXCEPTION 'one part became two'; END IF;
 IF EXISTS(SELECT 1 FROM fitment_evidence WHERE variant_id IN (c1,c2)) THEN RAISE EXCEPTION 'a claim became evidence'; END IF;

 -- Changing it
 ord:=place_cod_order(buyer,gen_random_uuid(),o,2,1,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Buyer','+96170123456','beirut','Hamra street 1',NULL,c1);
 IF (SELECT variant_id FROM cod_orders WHERE order_id=ord) IS DISTINCT FROM c1 THEN RAISE EXCEPTION 'the car is missing from the order'; END IF;
 BEGIN PERFORM save_supplier_offer(seller,o,1,1100,1,3,'{}'); RAISE EXCEPTION 'sold stock taken away'; EXCEPTION WHEN SQLSTATE 'AP003' THEN NULL; END;
 BEGIN PERFORM save_supplier_offer(seller,o,1,1100,5,4,'{}'); RAISE EXCEPTION 'wrote over stock it had not seen'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM save_supplier_offer(other,o,1,1100,5,3,'{}'); RAISE EXCEPTION 'outsider changed a price'; EXCEPTION WHEN no_data_found THEN NULL; END;
 v:=save_supplier_offer(seller,o,1,1100,5,3,ARRAY[c2],ARRAY[c1]);
 BEGIN PERFORM save_supplier_offer(seller,u,1,550,1,1,'{}',ARRAY[c1]); RAISE EXCEPTION 'sibling erased an edit'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM save_supplier_offer(seller,u,1,550,1,1,'{}'); RAISE EXCEPTION 'legacy client erased an edit'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF (SELECT unit_minor FROM supplier_offers WHERE id=u)<>500 THEN RAISE EXCEPTION 'partial price save'; END IF;
 IF v<>2 OR save_supplier_offer(seller,o,2,1100,5,5,ARRAY[c2])<>2 THEN RAISE EXCEPTION 'version should move only with price or stock'; END IF;
 IF (SELECT array_agg(variant_id) FROM supplier_fitment WHERE organization_id=org)<>ARRAY[c2] THEN RAISE EXCEPTION 'cars not replaced'; END IF;
 v:=change_offer_status(seller,org,o,2,'paused');
 v:=change_offer_status(seller,org,o,v,'active');
 v:=change_offer_status(seller,org,o,v,'withdrawn');
 BEGIN PERFORM change_offer_status(seller,org,o,v,'active'); RAISE EXCEPTION 'withdrawn offer came back'; EXCEPTION WHEN serialization_failure THEN NULL; END;

 -- Telling people
 PERFORM queue_push(1000);
 INSERT INTO push_subscriptions(account_id,endpoint,p256dh,auth,lang) SELECT a,'https://push.example/'||a,repeat('A',87),repeat('A',22),'ar' FROM unnest(ARRAY[buyer,seller,other]) a;
 SELECT id INTO phone_sub FROM push_subscriptions WHERE account_id=seller;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),ord,'order.cod_placed','{}');
 IF queue_push(1000)<>1 OR queue_push(1000)<>0 THEN RAISE EXCEPTION 'an order must be announced once'; END IF;
 IF NOT EXISTS(SELECT 1 FROM push_deliveries WHERE subscription_id=phone_sub AND order_id=ord AND notice='placed') THEN RAISE EXCEPTION 'the supplier was not told'; END IF;
 PERFORM confirm_cod_order(seller,ord,1,300);
 PERFORM queue_push(1000);
 IF (SELECT count(*) FROM push_deliveries p JOIN push_subscriptions s ON s.id=p.subscription_id WHERE p.order_id=ord AND p.notice='confirmed' AND s.account_id=buyer)<>1 OR EXISTS(SELECT 1 FROM push_deliveries p JOIN push_subscriptions s ON s.id=p.subscription_id WHERE s.account_id=other AND p.order_id=ord) THEN RAISE EXCEPTION 'wrong people told'; END IF;
 SELECT count(*) INTO n FROM take_push(1000) t WHERE t.order_id=ord;
 IF n<>2 OR EXISTS(SELECT 1 FROM take_push(1000) t WHERE t.order_id=ord) THEN RAISE EXCEPTION 'a notice is handed out once per try'; END IF;
 UPDATE push_deliveries SET next_try_at=now() WHERE order_id=ord;
 SELECT count(*) INTO n FROM take_push(1000) t WHERE t.order_id=ord AND t.attempts=2 AND t.next_try_at=now()+interval '2 minutes';
 IF n<>2 THEN RAISE EXCEPTION 'unsent notices must be tried again, later each time'; END IF;
 UPDATE push_deliveries SET next_try_at=now(),created_at=now()-interval '2 days' WHERE order_id=ord;
 SELECT count(*) INTO n FROM take_push(1000) t WHERE t.order_id=ord;
 IF n<>0 OR (SELECT count(*) FROM push_deliveries WHERE order_id=ord AND failed_at IS NOT NULL)<>2 THEN RAISE EXCEPTION 'old news must be dropped'; END IF;
END $$;
ROLLBACK;
