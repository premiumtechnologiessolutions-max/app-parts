BEGIN;
INSERT INTO accounts(id) VALUES('50000000-0000-0000-0000-000000000001'),('50000000-0000-0000-0000-000000000002'),('50000000-0000-0000-0000-000000000003');
INSERT INTO organizations(id,name,status,phone) VALUES('50000000-0000-0000-0000-000000000010','Code fixture','active','+9611234567');
INSERT INTO memberships VALUES('50000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000010','supplier');
DO $$
DECLARE buyer uuid:='50000000-0000-0000-0000-000000000001'; seller uuid:='50000000-0000-0000-0000-000000000002'; other uuid:='50000000-0000-0000-0000-000000000003';
 org uuid:='50000000-0000-0000-0000-000000000010'; o uuid:=gen_random_uuid(); ord uuid; twin uuid; theirs uuid; good bytea:=sha256('1'); bad bytea:=sha256('2'); i integer; v bigint;
BEGIN
 PERFORM publish_supplier_offer(o,seller,org,NULL,'tyre','Code maker','PC-1','Synthetic','new',1000,30,'{}');
 ord:=place_cod_order(buyer,gen_random_uuid(),o,1,1,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Buyer','+96170123456','beirut','Hamra street 1',NULL,NULL);
 twin:=place_cod_order(buyer,gen_random_uuid(),o,1,1,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Buyer','+96170123456','beirut','Hamra street 1',NULL,NULL);
 theirs:=place_cod_order(other,gen_random_uuid(),o,1,1,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Other','+96170123456','beirut','Hamra street 1',NULL,NULL);

 -- Only the buyer's own order can send a code, once a minute for each number.
 BEGIN PERFORM ask_phone_code(gen_random_uuid(),other,ord,good); RAISE EXCEPTION 'a stranger asked for a code'; EXCEPTION WHEN no_data_found THEN NULL; END;
 IF prove_phone(buyer,ord,good)<>'gone' THEN RAISE EXCEPTION 'proved without a code'; END IF;
 IF ask_phone_code(gen_random_uuid(),buyer,ord,bad)<>'+96170123456' THEN RAISE EXCEPTION 'wrong number'; END IF;
 BEGIN PERFORM ask_phone_code(gen_random_uuid(),buyer,ord,good); RAISE EXCEPTION 'two codes in a minute'; EXCEPTION WHEN SQLSTATE 'AP004' THEN NULL; END;
 BEGIN PERFORM ask_phone_code(gen_random_uuid(),other,theirs,good); RAISE EXCEPTION 'one number, two codes in a minute'; EXCEPTION WHEN SQLSTATE 'AP004' THEN NULL; END;

 -- A newer code replaces the older one; five wrong tries end it.
 UPDATE phone_codes SET created_at=created_at-interval '2 minutes' WHERE phone='+96170123456';
 PERFORM ask_phone_code(gen_random_uuid(),buyer,ord,good);
 FOR i IN 1..4 LOOP IF prove_phone(buyer,ord,bad)<>'wrong' THEN RAISE EXCEPTION 'try % should be wrong, an old code included',i; END IF; END LOOP;
 IF prove_phone(buyer,ord,bad)<>'gone' OR prove_phone(buyer,ord,good)<>'gone' THEN RAISE EXCEPTION 'a sixth try was allowed'; END IF;

 -- An expired code is no code. The right one proves the number for every order of this device, and for no other.
 UPDATE phone_codes SET created_at=created_at-interval '2 minutes' WHERE phone='+96170123456';
 PERFORM ask_phone_code(gen_random_uuid(),buyer,ord,good);
 UPDATE phone_codes SET expires_at=now() WHERE closed_at IS NULL;
 IF prove_phone(buyer,ord,good)<>'gone' THEN RAISE EXCEPTION 'an expired code worked'; END IF;
 UPDATE phone_codes SET expires_at=now()+interval '1 minute' WHERE closed_at IS NULL;
 IF prove_phone(other,theirs,good)<>'gone' THEN RAISE EXCEPTION 'another device used the code'; END IF;
 IF prove_phone(buyer,twin,good)<>'proved' OR prove_phone(buyer,ord,bad)<>'proved' THEN RAISE EXCEPTION 'the right code failed'; END IF;
 IF (SELECT count(*) FROM proved_phones WHERE phone='+96170123456')<>1 THEN RAISE EXCEPTION 'proof given to the wrong account'; END IF;
 BEGIN PERFORM ask_phone_code(gen_random_uuid(),buyer,ord,good); RAISE EXCEPTION 'a proved number got a code'; EXCEPTION WHEN SQLSTATE 'AP006' THEN NULL; END;

 -- Five codes a day for one number, whoever asks.
 FOR i IN 1..2 LOOP
  UPDATE phone_codes SET created_at=created_at-interval '2 minutes' WHERE phone='+96170123456';
  PERFORM ask_phone_code(gen_random_uuid(),other,theirs,good);
 END LOOP;
 UPDATE phone_codes SET created_at=created_at-interval '2 minutes' WHERE phone='+96170123456';
 BEGIN PERFORM ask_phone_code(gen_random_uuid(),other,theirs,good); RAISE EXCEPTION 'a sixth code in a day'; EXCEPTION WHEN SQLSTATE 'AP005' THEN NULL; END;

 -- A corrected number is not proved, a landline cannot be, and a stale page changes nothing.
 SELECT version INTO v FROM orders WHERE id=ord;
 BEGIN PERFORM change_cod_phone(other,ord,v,'+9613123456'); RAISE EXCEPTION 'a stranger changed the number'; EXCEPTION WHEN no_data_found THEN NULL; END;
 BEGIN PERFORM change_cod_phone(buyer,ord,v-1,'+9613123456'); RAISE EXCEPTION 'stale change'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF change_cod_phone(buyer,ord,v,'+9611345678')<>v+1 THEN RAISE EXCEPTION 'version did not move'; END IF;
 IF EXISTS(SELECT 1 FROM proved_phones p JOIN cod_orders c ON c.phone=p.phone WHERE c.order_id=ord) THEN RAISE EXCEPTION 'the new number inherited the proof'; END IF;
 BEGIN PERFORM ask_phone_code(gen_random_uuid(),buyer,ord,good); RAISE EXCEPTION 'a landline got a code'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 FOR i IN 1..3 LOOP PERFORM place_cod_order(other,gen_random_uuid(),o,1,1,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'Test Other','+96176999999','beirut','Hamra street 1',NULL,NULL); END LOOP;
 PERFORM change_cod_phone(other,theirs,1,'+96176999999');
 PERFORM change_cod_phone(buyer,twin,1,'+96176999999');
 BEGIN PERFORM change_cod_phone(buyer,ord,v+1,'+96176999999'); RAISE EXCEPTION 'a change went round the limit on open orders'; EXCEPTION WHEN program_limit_exceeded THEN NULL; END;
 PERFORM confirm_cod_order(seller,ord,v+1,0);
 PERFORM advance_cod_order(seller,ord,v+2,'shipped');
 BEGIN PERFORM change_cod_phone(buyer,ord,v+3,'+9613123456'); RAISE EXCEPTION 'number changed after sending'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM ask_phone_code(gen_random_uuid(),buyer,ord,good); RAISE EXCEPTION 'code for an order already sent'; EXCEPTION WHEN serialization_failure THEN NULL; END;
END $$;
ROLLBACK;
