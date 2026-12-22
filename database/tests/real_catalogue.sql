BEGIN;
INSERT INTO accounts(id) VALUES('49000000-0000-0000-0000-000000000001'),('49000000-0000-0000-0000-000000000002'),('49000000-0000-0000-0000-000000000003');
INSERT INTO organizations(id,name,status) VALUES('49000000-0000-0000-0000-000000000010','Scrapyard one','active'),('49000000-0000-0000-0000-000000000011','Scrapyard two','active');
INSERT INTO memberships VALUES('49000000-0000-0000-0000-000000000002','49000000-0000-0000-0000-000000000010','supplier'),('49000000-0000-0000-0000-000000000003','49000000-0000-0000-0000-000000000011','supplier');
INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market,body,source) VALUES('49000000-0000-0000-0000-000000000021','Yard','Van',2010,'','LB','van','test');
DO $$
DECLARE buyer uuid:='49000000-0000-0000-0000-000000000001'; seller uuid:='49000000-0000-0000-0000-000000000002'; rival uuid:='49000000-0000-0000-0000-000000000003';
 org uuid:='49000000-0000-0000-0000-000000000010'; org2 uuid:='49000000-0000-0000-0000-000000000011'; car uuid:='49000000-0000-0000-0000-000000000021';
 o uuid:=gen_random_uuid(); mirror uuid; ord uuid; d text;
BEGIN
 -- A used part without a number
 BEGIN PERFORM publish_supplier_offer(gen_random_uuid(),seller,org,NULL,'side_mirror','Yard','','Left','used',1000,1,'{}'); RAISE EXCEPTION 'an empty number went in'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM publish_supplier_offer(gen_random_uuid(),seller,org,NULL,'side_mirror','Yard',NULL,'Left','new',1000,1,'{}'); RAISE EXCEPTION 'a new part without a number went in'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM publish_supplier_offer(o,seller,org,NULL,'side_mirror','Yard',NULL,'Left','used',1000,1,ARRAY[car]);
 SELECT part_id INTO mirror FROM supplier_offers WHERE id=o;
 IF (SELECT numbered FROM parts WHERE id=mirror) THEN RAISE EXCEPTION 'the missing number is not recorded as missing'; END IF;
 BEGIN PERFORM publish_supplier_offer(gen_random_uuid(),seller,org,NULL,'side_mirror','yard',NULL,'Left','used',900,1,'{}'); RAISE EXCEPTION 'listed twice';
 EXCEPTION WHEN SQLSTATE 'AP002' THEN GET STACKED DIAGNOSTICS d=PG_EXCEPTION_DETAIL; IF d<>o::text THEN RAISE EXCEPTION 'wrong twin'; END IF; END;
 PERFORM publish_supplier_offer(gen_random_uuid(),seller,org,NULL,'side_mirror','Yard',NULL,'Right','used',1000,1,'{}');
 PERFORM publish_supplier_offer(gen_random_uuid(),rival,org2,NULL,'side_mirror','Yard',NULL,'Left','used',1000,1,'{}');
 IF (SELECT count(*) FROM parts WHERE NOT numbered AND added_by IN (org,org2))<>3 THEN RAISE EXCEPTION 'two pieces were taken for one'; END IF;
 BEGIN PERFORM publish_supplier_offer(gen_random_uuid(),rival,org2,mirror,NULL,NULL,NULL,NULL,'used',1000,1,'{}'); RAISE EXCEPTION 'a rival stocked a piece it does not have'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM publish_supplier_offer(gen_random_uuid(),seller,org,mirror,NULL,NULL,NULL,NULL,'new',1000,1,'{}'); RAISE EXCEPTION 'a used piece became new'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

 -- The engine the driver told us
 BEGIN INSERT INTO vehicles(id,owner_id,variant_id,engine_said) VALUES(gen_random_uuid(),buyer,car,'big'); RAISE EXCEPTION 'any word passed for an engine'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO vehicles(id,owner_id,variant_id,engine_said) VALUES(gen_random_uuid(),buyer,car,'1.6'),(gen_random_uuid(),rival,car,'2.0');
 ord:=place_cod_order(buyer,gen_random_uuid(),o,1,1,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Buyer','+96170123456','beirut','Hamra street 1',NULL,car);
 IF (SELECT engine_said FROM cod_orders WHERE order_id=ord) IS DISTINCT FROM '1.6' THEN RAISE EXCEPTION 'the engine is missing from the order'; END IF;
END $$;
ROLLBACK;
