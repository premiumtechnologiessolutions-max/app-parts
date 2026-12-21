BEGIN;
INSERT INTO accounts(id,status) VALUES('10000000-0000-0000-0000-000000000001','active');
INSERT INTO organizations(id,name,status) VALUES('10000000-0000-0000-0000-000000000002','Synthetic supplier','active');
INSERT INTO memberships(account_id,organization_id,role) VALUES('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','supplier');
INSERT INTO manufacturers(id,name) VALUES('10000000-0000-0000-0000-000000000003','Synthetic manufacturer');
INSERT INTO parts(id,manufacturer_id,part_number,description) VALUES('10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000003','TEST-1','Synthetic part');
SELECT create_supplier_offer('10000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004','new','USD',1000,10);
UPDATE inventory SET reserved=4 WHERE offer_id='10000000-0000-0000-0000-000000000005';
DO $$
DECLARE actor uuid:='10000000-0000-0000-0000-000000000001'; org uuid:='10000000-0000-0000-0000-000000000002'; offer uuid:='10000000-0000-0000-0000-000000000005';
BEGIN
 IF revise_supplier_offer(actor,org,offer,0,1200,8)<>1 THEN RAISE EXCEPTION 'wrong version'; END IF;
 BEGIN PERFORM revise_supplier_offer(actor,org,offer,0,1300,8); RAISE EXCEPTION 'stale revision accepted'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM revise_supplier_offer(actor,org,offer,1,1300,3); RAISE EXCEPTION 'reserved stock violated'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF NOT EXISTS(SELECT 1 FROM offer_revisions WHERE offer_id=offer AND version=1 AND old_price=1000 AND new_price=1200 AND old_stock=10 AND new_stock=8) THEN RAISE EXCEPTION 'audit missing'; END IF;
END $$;
ROLLBACK;
