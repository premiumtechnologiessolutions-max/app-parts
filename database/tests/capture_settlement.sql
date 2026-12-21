BEGIN;
INSERT INTO accounts(id,status) VALUES('50000000-0000-0000-0000-000000000001','active');
INSERT INTO organizations(id,name,status) VALUES('50000000-0000-0000-0000-000000000002','Settlement fixture','active');
INSERT INTO manufacturers(id,name) VALUES('50000000-0000-0000-0000-000000000003','Settlement fixture');
INSERT INTO parts(id,manufacturer_id,part_number,description) VALUES('50000000-0000-0000-0000-000000000004','50000000-0000-0000-0000-000000000003','TEST','Synthetic part');
INSERT INTO inventory(offer_id,on_hand) VALUES('50000000-0000-0000-0000-000000000005',5);
INSERT INTO supplier_offers(id,organization_id,part_id,condition,currency,unit_minor,status) VALUES('50000000-0000-0000-0000-000000000005','50000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000004','new','USD',1200,'active');
INSERT INTO ledger_accounts(id,currency,name) VALUES('50000000-0000-0000-0000-000000000006','USD','Fixture clearing'),('50000000-0000-0000-0000-000000000007','USD','Fixture funds');
DO $$
DECLARE b uuid:='50000000-0000-0000-0000-000000000001'; offer uuid:='50000000-0000-0000-0000-000000000005'; ord uuid:=gen_random_uuid(); intent uuid:=gen_random_uuid(); journal uuid:=gen_random_uuid();
BEGIN
 PERFORM checkout_single_offer(b,gen_random_uuid(),offer,2,0,ord,gen_random_uuid(),gen_random_uuid());
 PERFORM create_payment_intent(b,ord,intent);
 UPDATE payment_intents SET state='submitted',provider='settlement_fixture',provider_reference='ref' WHERE id=intent;
 PERFORM record_verified_capture('settlement_fixture','evt','ref','USD',2400,repeat('a',64));
 BEGIN
 PERFORM settle_capture('settlement_fixture','evt',journal,gen_random_uuid());
 RAISE EXCEPTION 'unexpected success';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'missing ledger mapping' THEN RAISE; END IF; END;
 IF (SELECT state FROM orders WHERE id=ord)<>'pending_payment' THEN RAISE EXCEPTION 'premature settlement'; END IF;
 INSERT INTO payment_ledger_mapping VALUES('settlement_fixture','USD','50000000-0000-0000-0000-000000000006','50000000-0000-0000-0000-000000000007');
 IF settle_capture('settlement_fixture','evt',journal,gen_random_uuid())<>'settled' THEN RAISE EXCEPTION 'settlement failed'; END IF;
 IF settle_capture('settlement_fixture','evt',gen_random_uuid(),gen_random_uuid())<>'settled' THEN RAISE EXCEPTION 'replay failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM inventory WHERE offer_id=offer AND on_hand=3 AND reserved=0) THEN RAISE EXCEPTION 'stock incorrect'; END IF;
 IF (SELECT state FROM orders WHERE id=ord)<>'paid' THEN RAISE EXCEPTION 'order not paid'; END IF;
 IF (SELECT state FROM payment_intents WHERE id=intent)<>'captured' THEN RAISE EXCEPTION 'intent not captured'; END IF;
 IF NOT EXISTS(SELECT 1 FROM journal_entries WHERE id=journal AND sealed) THEN RAISE EXCEPTION 'journal not sealed'; END IF;
 IF (SELECT count(*) FROM outbox WHERE aggregate_id=ord AND event_type='order.paid')<>1 THEN RAISE EXCEPTION 'duplicate event'; END IF;
 PERFORM record_verified_capture('settlement_fixture','evt2','ref','USD',2400,repeat('b',64));
 IF settle_capture('settlement_fixture','evt2',gen_random_uuid(),gen_random_uuid())<>'reconciliation_required' THEN RAISE EXCEPTION 'second capture accepted'; END IF;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
