BEGIN;
INSERT INTO accounts(id) VALUES('52000000-0000-0000-0000-000000000001'),('52000000-0000-0000-0000-000000000002'),('52000000-0000-0000-0000-000000000003'),('52000000-0000-0000-0000-000000000004');
INSERT INTO organizations(id,name,status,phone) VALUES('52000000-0000-0000-0000-000000000010','Admin fixture','active','+9611234567');
INSERT INTO memberships VALUES('52000000-0000-0000-0000-000000000002','52000000-0000-0000-0000-000000000010','supplier');
INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market) VALUES('52000000-0000-0000-0000-000000000021','Admin','One',2010,'1.6','LB'),('52000000-0000-0000-0000-000000000022','Admin','One',2011,'1.6','LB');
DO $$
DECLARE buyer uuid:='52000000-0000-0000-0000-000000000001'; seller uuid:='52000000-0000-0000-0000-000000000002'; boss uuid:='52000000-0000-0000-0000-000000000003'; other uuid:='52000000-0000-0000-0000-000000000004';
 org uuid:='52000000-0000-0000-0000-000000000010'; c1 uuid:='52000000-0000-0000-0000-000000000021'; c2 uuid:='52000000-0000-0000-0000-000000000022';
 h bytea:=decode(repeat('ab',32),'hex'); o uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); p uuid; p2 uuid; ord uuid; v integer; d text; n integer; r record; who uuid;
BEGIN
 -- Coming in
 INSERT INTO admin_invites(token_hash,name,expires_at) VALUES(h,'Boss',now()+interval '1 hour');
 BEGIN PERFORM redeem_admin_invite(decode(repeat('cd',32),'hex'),boss); RAISE EXCEPTION 'wrong link worked'; EXCEPTION WHEN no_data_found THEN NULL; END;
 IF redeem_admin_invite(h,boss)<>'Boss' THEN RAISE EXCEPTION 'no name'; END IF;
 BEGIN PERFORM redeem_admin_invite(h,other); RAISE EXCEPTION 'one link let two in'; EXCEPTION WHEN no_data_found THEN NULL; END;

 PERFORM publish_supplier_offer(o,seller,org,NULL,'tyre','Admin maker','AD-1','Synthetic','new',1000,5,ARRAY[c1,c2]);
 PERFORM publish_supplier_offer(u,seller,org,NULL,'tyre','Admin maker','AD-2','Synthetic','new',1000,5,'{}');
 SELECT part_id INTO p FROM supplier_offers WHERE id=o; SELECT part_id INTO p2 FROM supplier_offers WHERE id=u;

 -- Nobody else can do any of it: a stranger, a supplier, an admin whose time is over or was cut short
 INSERT INTO admins(account_id,name,granted_at,expires_at) VALUES(buyer,'Expired',now()-interval '31 days',now()-interval '1 day');
 INSERT INTO admins(account_id,name,expires_at,revoked_at) VALUES(other,'Revoked',now()+interval '1 day',now());
 FOREACH who IN ARRAY ARRAY[seller,buyer,other,gen_random_uuid()] LOOP
  FOREACH d IN ARRAY ARRAY[
   format('review_fitment(%L,%L,ARRAY[%L]::uuid[],''verified'',''A source'')',who,p,c1),format('retract_fitment(%L,%L,ARRAY[%L]::uuid[])',who,p,c1),
   format('save_part_details(%L,%L,''tyre'',''X'',''X'',''X'')',who,p),format('set_part_hidden(%L,%L,true)',who,p),format('add_supplier(%L,gen_random_uuid(),''X'',NULL)',who),
   format('invite_supplier(%L,%L,%L)',who,org,h),format('set_supplier_status(%L,%L,''suspended'')',who,org),format('remove_supplier_device(%L,%L,%L)',who,org,seller),
   format('close_cod_order(%L,%L,1)',who,o),format('revoke_admin(%L,%L)',who,boss),format('forget_missed_search(%L,''x'')',who)] LOOP
   BEGIN EXECUTE 'SELECT '||d; RAISE EXCEPTION 'let in: %',d; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
 END LOOP;

 -- Fit: a source is needed, the newest decision stands alone, and taking it back leaves nothing said
 BEGIN PERFORM review_fitment(boss,p,ARRAY[c1],'verified',' '); RAISE EXCEPTION 'confirmed without a source'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF review_fitment(boss,p,ARRAY[c1,c2,c2],'verified','Catalogue p. 1')<>2 THEN RAISE EXCEPTION 'wrong count of cars'; END IF;
 PERFORM review_fitment(boss,p,ARRAY[c2],'incompatible','Catalogue p. 2');
 SELECT count(*) FILTER (WHERE active) AS live,count(*) AS kept,min(status) FILTER (WHERE active) AS says INTO r FROM fitment_evidence WHERE part_id=p AND variant_id=c2;
 IF (r.live,r.kept,r.says) IS DISTINCT FROM (1::bigint,2::bigint,'incompatible') THEN RAISE EXCEPTION 'two answers for one car, or history lost'; END IF;
 PERFORM review_fitment(boss,p,ARRAY[c2],'verified','Catalogue p. 1');
 IF (SELECT array_agg(status) FROM fitment_evidence WHERE part_id=p AND variant_id=c2 AND active)<>ARRAY['verified'] THEN RAISE EXCEPTION 'a changed mind was not recorded'; END IF;
 n:=retract_fitment(boss,p,ARRAY[c2]);
 IF n<>1 OR EXISTS(SELECT 1 FROM fitment_evidence WHERE part_id=p AND variant_id=c2 AND active) THEN RAISE EXCEPTION 'not taken back'; END IF;
 IF NOT EXISTS(SELECT 1 FROM fitment_evidence WHERE part_id=p AND variant_id=c1 AND active AND reviewed AND reviewed_by=boss) THEN RAISE EXCEPTION 'reviewer missing'; END IF;

 -- Names: checked, and never turned into another part's double
 BEGIN PERFORM save_part_details(boss,p,'tyre','ADMIN MAKER','ad2','Better'); RAISE EXCEPTION 'two parts became one number';
 EXCEPTION WHEN SQLSTATE 'AP008' THEN GET STACKED DIAGNOSTICS d=PG_EXCEPTION_DETAIL; IF d<>p2::text THEN RAISE EXCEPTION 'wrong twin'; END IF; END;
 PERFORM save_part_details(boss,p,'wheel_rim','Admin maker','AD-9',NULL);
 IF (SELECT (kind,part_number,description,checked_at IS NOT NULL) FROM parts WHERE id=p) IS DISTINCT FROM ('wheel_rim'::text,'AD-9'::text,'Synthetic'::text,true) THEN RAISE EXCEPTION 'details not saved'; END IF;

 -- Hiding stops every offer, whatever the supplier tries
 SELECT version INTO v FROM supplier_offers WHERE id=o;
 PERFORM set_part_hidden(boss,p,true);
 IF (SELECT (status,version) FROM supplier_offers WHERE id=o) IS DISTINCT FROM ('paused'::text,v+1) THEN RAISE EXCEPTION 'still on sale'; END IF;
 BEGIN PERFORM change_offer_status(seller,org,o,v+1,'active'); RAISE EXCEPTION 'hidden part back on sale'; EXCEPTION WHEN SQLSTATE 'AP007' THEN NULL; END;
 BEGIN PERFORM publish_supplier_offer(gen_random_uuid(),seller,org,p,NULL,NULL,NULL,NULL,'used',900,1,'{}'); RAISE EXCEPTION 'hidden part listed again'; EXCEPTION WHEN SQLSTATE 'AP007' THEN NULL; END;
 BEGIN PERFORM place_cod_order(buyer,gen_random_uuid(),o,1,v+1,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Buyer','+96170123456','beirut','Hamra street 1',NULL,NULL); RAISE EXCEPTION 'hidden part sold'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM set_part_hidden(boss,p,true); RAISE EXCEPTION 'hidden twice'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 PERFORM set_part_hidden(boss,p,false);
 v:=change_offer_status(seller,org,o,v+1,'active');

 -- An order that stands still: closed once, stock back, both sides told, the customer's details nowhere in the record
 DELETE FROM outbox;
 INSERT INTO push_subscriptions(account_id,endpoint,p256dh,auth,lang) SELECT a,'https://push.example/'||a,repeat('A',87),repeat('A',22),'ar' FROM unnest(ARRAY[buyer,seller,other]) a;
 ord:=place_cod_order(buyer,gen_random_uuid(),o,2,v,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Buyer','+96170123456','beirut','Hamra street 1',NULL,c1);
 PERFORM queue_push(1000);
 BEGIN PERFORM close_cod_order(boss,ord,0); RAISE EXCEPTION 'closed on old news'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 PERFORM close_cod_order(boss,ord,1);
 IF (SELECT reserved FROM inventory WHERE offer_id=o)<>0 THEN RAISE EXCEPTION 'stock still held'; END IF;
 IF (SELECT step FROM cod_order_events WHERE order_id=ord ORDER BY version DESC LIMIT 1)<>'closed' THEN RAISE EXCEPTION 'step missing'; END IF;
 BEGIN PERFORM close_cod_order(boss,ord,2); RAISE EXCEPTION 'closed twice'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 n:=queue_push(1000);
 IF n<>2 OR (SELECT array_agg(x.notice||':'||s.account_id ORDER BY x.notice) FROM push_deliveries x JOIN push_subscriptions s ON s.id=x.subscription_id WHERE x.order_id=ord AND x.notice IN ('closed','stopped'))<>ARRAY['closed:'||buyer,'stopped:'||seller] THEN RAISE EXCEPTION 'the wrong people were told'; END IF;
 IF EXISTS(SELECT 1 FROM admin_actions WHERE detail::text ~ 'Test Buyer|70123456|Hamra') THEN RAISE EXCEPTION 'customer in the record'; END IF;
 -- One that is on the road is not ours to close
 ord:=place_cod_order(buyer,gen_random_uuid(),o,1,v,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Buyer','+96170123456','beirut','Hamra street 1',NULL,NULL);
 PERFORM confirm_cod_order(seller,ord,1,0); PERFORM advance_cod_order(seller,ord,2,'shipped');
 BEGIN PERFORM close_cod_order(boss,ord,3); RAISE EXCEPTION 'closed on the road'; EXCEPTION WHEN serialization_failure THEN NULL; END;

 -- Suppliers
 PERFORM add_supplier(boss,gen_random_uuid(),'New shop',NULL);
 BEGIN PERFORM add_supplier(boss,gen_random_uuid(),'NEW SHOP',NULL); RAISE EXCEPTION 'one shop twice'; EXCEPTION WHEN SQLSTATE 'AP008' THEN NULL; END;
 PERFORM invite_supplier(boss,org,h);
 PERFORM set_supplier_status(boss,org,'suspended');
 IF acts_for_supplier(seller,org) THEN RAISE EXCEPTION 'suspended shop still works'; END IF;
 BEGIN PERFORM redeem_supplier_invite(h,other); RAISE EXCEPTION 'came into a suspended shop'; EXCEPTION WHEN no_data_found THEN NULL; END;
 PERFORM set_supplier_status(boss,org,'active');
 PERFORM remove_supplier_device(boss,org,seller);
 IF acts_for_supplier(seller,org) OR EXISTS(SELECT 1 FROM supplier_invites WHERE organization_id=org AND used_at IS NULL) THEN RAISE EXCEPTION 'a lost phone can come back'; END IF;

 -- Searches
 PERFORM note_missed_search('turbo'); PERFORM note_missed_search('turbo');
 INSERT INTO missed_searches(term,last_at) VALUES('old',now()-interval '91 days');
 PERFORM note_missed_search('kit');
 IF (SELECT array_agg(term||times ORDER BY term) FROM missed_searches WHERE term IN ('turbo','kit','old'))<>ARRAY['kit1','turbo2'] THEN RAISE EXCEPTION 'searches miscounted'; END IF;
 PERFORM forget_missed_search(boss,'turbo');
 IF EXISTS(SELECT 1 FROM missed_searches WHERE term='turbo') THEN RAISE EXCEPTION 'word still there'; END IF;

 -- The record holds every change and lets go of none
 SELECT count(DISTINCT action) INTO n FROM admin_actions WHERE actor_id=boss;
 IF n<>14 THEN RAISE EXCEPTION 'changes missing from the record: %',n; END IF;
 BEGIN DELETE FROM admin_actions; RAISE EXCEPTION 'record deleted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE admin_actions SET actor_name='x'; RAISE EXCEPTION 'record rewritten'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM revoke_admin(boss,boss);
 BEGIN PERFORM forget_missed_search(boss,'kit'); RAISE EXCEPTION 'still an admin'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
