BEGIN;
INSERT INTO accounts(id,status) VALUES('20000000-0000-0000-0000-000000000001','active');
INSERT INTO organizations(id,name,status) VALUES('20000000-0000-0000-0000-000000000002','Checkout fixture','active');
INSERT INTO manufacturers(id,name) VALUES('20000000-0000-0000-0000-000000000003','Checkout fixture');
INSERT INTO parts(id,manufacturer_id,part_number,description) VALUES('20000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000003','TEST','Synthetic part');
INSERT INTO inventory(offer_id,on_hand) VALUES('20000000-0000-0000-0000-000000000005',5);
INSERT INTO supplier_offers(id,organization_id,part_id,condition,currency,unit_minor,status) VALUES('20000000-0000-0000-0000-000000000005','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000004','new','USD',1200,'active');
DO $$
DECLARE b uuid:='20000000-0000-0000-0000-000000000001'; o uuid:='20000000-0000-0000-0000-000000000005'; k uuid:=gen_random_uuid(); ord uuid:=gen_random_uuid(); res uuid:=gen_random_uuid(); ev uuid:=gen_random_uuid();
BEGIN
 IF checkout_single_offer(b,k,o,2,0,ord,res,ev)<>ord THEN RAISE EXCEPTION 'wrong order'; END IF;
 IF checkout_single_offer(b,k,o,2,0,gen_random_uuid(),gen_random_uuid(),gen_random_uuid())<>ord THEN RAISE EXCEPTION 'replay failed'; END IF;
 BEGIN PERFORM checkout_single_offer(b,k,o,3,0,gen_random_uuid(),gen_random_uuid(),gen_random_uuid()); RAISE EXCEPTION 'conflicting replay accepted'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM checkout_single_offer(b,gen_random_uuid(),o,4,0,gen_random_uuid(),gen_random_uuid(),gen_random_uuid()); RAISE EXCEPTION 'oversell accepted'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF (SELECT reserved FROM inventory WHERE offer_id=o)<>2 THEN RAISE EXCEPTION 'incorrect reserved quantity'; END IF;
 IF NOT EXISTS(SELECT 1 FROM order_lines WHERE order_id=ord AND quantity=2 AND unit_minor=1200) THEN RAISE EXCEPTION 'missing snapshot'; END IF;
 IF (SELECT count(*) FROM outbox WHERE aggregate_id=ord)<>1 THEN RAISE EXCEPTION 'incorrect outbox'; END IF;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
