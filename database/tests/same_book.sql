BEGIN;
INSERT INTO accounts(id) VALUES('54000000-0000-0000-0000-000000000001'),('54000000-0000-0000-0000-000000000002'),('54000000-0000-0000-0000-000000000003');
INSERT INTO organizations(id,name,status) VALUES('54000000-0000-0000-0000-000000000010','Code fixture','active');
INSERT INTO memberships VALUES('54000000-0000-0000-0000-000000000002','54000000-0000-0000-0000-000000000010','supplier');
DO $$
DECLARE me uuid:='54000000-0000-0000-0000-000000000001'; shop uuid:='54000000-0000-0000-0000-000000000002'; new_phone uuid:='54000000-0000-0000-0000-000000000003';
 a bytea:=decode(repeat('a1',32),'hex'); b bytea:=decode(repeat('b2',32),'hex'); s bytea:=decode(repeat('c3',32),'hex'); s2 bytea:=decode(repeat('d4',32),'hex'); was bytea:=decode(repeat('e5',32),'hex');
BEGIN
 -- A shop's device, or an admin's, gives nobody a code
 BEGIN PERFORM make_device_code(shop,a); RAISE EXCEPTION 'a shop gave itself away'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Only the newest code works, once, and the phone that joins stops being who it was
 INSERT INTO customer_sessions(token_hash,account_id,expires_at) VALUES(was,new_phone,now()+interval '1 day');
 PERFORM make_device_code(me,a); PERFORM make_device_code(me,b);
 BEGIN PERFORM join_account(a,s,was,400); RAISE EXCEPTION 'an old code worked'; EXCEPTION WHEN no_data_found THEN NULL; END;
 IF join_account(b,s,was,400)<>me THEN RAISE EXCEPTION 'wrong account'; END IF;
 IF (SELECT revoked_at FROM customer_sessions WHERE token_hash=was) IS NULL THEN RAISE EXCEPTION 'two people on one phone'; END IF;
 BEGIN PERFORM join_account(b,s2,NULL,400); RAISE EXCEPTION 'one code, two phones'; EXCEPTION WHEN no_data_found THEN NULL; END;
 -- Fifteen minutes, and not if the driver has opened a shop since
 PERFORM make_device_code(me,a);
 UPDATE device_codes SET created_at=now()-interval '20 minutes',expires_at=now()-interval '5 minutes';
 BEGIN PERFORM join_account(a,s2,NULL,400); RAISE EXCEPTION 'a stale code worked'; EXCEPTION WHEN no_data_found THEN NULL; END;
 PERFORM make_device_code(me,a);
 INSERT INTO memberships VALUES(me,'54000000-0000-0000-0000-000000000010','supplier');
 BEGIN PERFORM join_account(a,s2,NULL,400); RAISE EXCEPTION 'a code opened a shop'; EXCEPTION WHEN no_data_found THEN NULL; END;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
