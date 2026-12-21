BEGIN;
INSERT INTO accounts(id) VALUES('21000000-0000-0000-0000-000000000001'),('21000000-0000-0000-0000-000000000002'),('21000000-0000-0000-0000-000000000003');
INSERT INTO organizations(id,name,status) VALUES('21000000-0000-0000-0000-000000000010','COD fixture','active');
INSERT INTO memberships VALUES('21000000-0000-0000-0000-000000000002','21000000-0000-0000-0000-000000000010','supplier');
INSERT INTO manufacturers VALUES('21000000-0000-0000-0000-000000000011','COD fixture');
INSERT INTO parts(id,manufacturer_id,part_number,description) VALUES('21000000-0000-0000-0000-000000000012','21000000-0000-0000-0000-000000000011','COD','Synthetic');
INSERT INTO inventory(offer_id,on_hand) VALUES('21000000-0000-0000-0000-000000000013',10);
INSERT INTO supplier_offers(id,organization_id,part_id,condition,currency,unit_minor,status) VALUES('21000000-0000-0000-0000-000000000013','21000000-0000-0000-0000-000000000010','21000000-0000-0000-0000-000000000012','new','USD',2500,'active');
CREATE FUNCTION pg_temp.place(k uuid) RETURNS uuid LANGUAGE sql AS $$SELECT place_cod_order('21000000-0000-0000-0000-000000000001',k,'21000000-0000-0000-0000-000000000013',1,0,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Buyer','+96170123456','beirut','Hamra street 1',NULL)$$;
DO $$
DECLARE buyer uuid:='21000000-0000-0000-0000-000000000001'; seller uuid:='21000000-0000-0000-0000-000000000002'; other uuid:='21000000-0000-0000-0000-000000000003'; offer uuid:='21000000-0000-0000-0000-000000000013'; k uuid:=gen_random_uuid(); a uuid; b uuid; i int;
BEGIN
 a:=pg_temp.place(k);
 IF pg_temp.place(k)<>a THEN RAISE EXCEPTION 'replay created a second order'; END IF;
 BEGIN PERFORM advance_cod_order(other,a,1,'confirmed'); RAISE EXCEPTION 'outsider advanced order'; EXCEPTION WHEN no_data_found THEN NULL; END;
 BEGIN PERFORM advance_cod_order(seller,a,1,'shipped'); RAISE EXCEPTION 'shipped before confirmation'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 PERFORM advance_cod_order(seller,a,1,'confirmed');
 BEGIN PERFORM cancel_cod_order(buyer,a); RAISE EXCEPTION 'cancelled after confirmation'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 PERFORM advance_cod_order(seller,a,2,'shipped');
 PERFORM advance_cod_order(seller,a,3,'delivered');
 IF (SELECT (on_hand,reserved) FROM inventory WHERE offer_id=offer) IS DISTINCT FROM (9::bigint,0::bigint) THEN RAISE EXCEPTION 'delivery did not consume stock'; END IF;
 b:=pg_temp.place(gen_random_uuid());
 IF NOT cancel_cod_order(buyer,b) OR cancel_cod_order(buyer,b) THEN RAISE EXCEPTION 'cancel not idempotent'; END IF;
 IF (SELECT reserved FROM inventory WHERE offer_id=offer)<>0 THEN RAISE EXCEPTION 'cancel leaked stock'; END IF;
 FOR i IN 1..5 LOOP PERFORM pg_temp.place(gen_random_uuid()); END LOOP;
 BEGIN PERFORM pg_temp.place(gen_random_uuid()); RAISE EXCEPTION 'open order limit missing'; EXCEPTION WHEN program_limit_exceeded THEN NULL; END;
END $$;
ROLLBACK;
