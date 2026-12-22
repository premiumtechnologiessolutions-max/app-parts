BEGIN;
INSERT INTO accounts(id) VALUES('53000000-0000-0000-0000-000000000001'),('53000000-0000-0000-0000-000000000002'),('53000000-0000-0000-0000-000000000003');
INSERT INTO vehicle_variants(id,make,model,model_year,engine_code,market) VALUES('53000000-0000-0000-0000-000000000021','Book','One',2010,'1.6','LB');
INSERT INTO vehicles(id,owner_id,variant_id) VALUES('53000000-0000-0000-0000-000000000031','53000000-0000-0000-0000-000000000001','53000000-0000-0000-0000-000000000021'),('53000000-0000-0000-0000-000000000032','53000000-0000-0000-0000-000000000001','53000000-0000-0000-0000-000000000021');
DO $$
DECLARE me uuid:='53000000-0000-0000-0000-000000000001'; other uuid:='53000000-0000-0000-0000-000000000002'; boss uuid:='53000000-0000-0000-0000-000000000003';
 car uuid:='53000000-0000-0000-0000-000000000031'; second uuid:='53000000-0000-0000-0000-000000000032'; t date:=today_here(); d text; e1 uuid; e2 uuid; o record; r car_reminders%ROWTYPE; n integer; p uuid;
BEGIN
 -- Nobody touches another person's car
 FOREACH d IN ARRAY ARRAY[
  format('add_car_entry(%L,%L,''oil'','''','''',%L,1000,NULL,NULL,NULL)',other,car,t),format('remove_car_entry(%L,%L,gen_random_uuid())',other,car),
  format('set_car_reminder(%L,%L,''insurance'','''',%L,NULL,NULL,NULL)',other,car,t+30),format('set_odometer(%L,%L,5000)',other,car)] LOOP
  BEGIN EXECUTE 'SELECT '||d; RAISE EXCEPTION 'let in: %',d; EXCEPTION WHEN no_data_found THEN NULL; END;
 END LOOP;

 -- One reading gives no pace, and neither do two in one fortnight
 e1:=add_car_entry(me,car,'oil','','',t-100,80000,4500,5000,6);
 SELECT * INTO o FROM car_odometer(car);
 IF o.km<>80000 OR o.per_day IS NOT NULL THEN RAISE EXCEPTION 'a pace out of nothing'; END IF;
 PERFORM add_car_entry(me,car,'wash','','',t-95,80100,500,NULL,NULL);
 IF (SELECT per_day FROM car_odometer(car)) IS NOT NULL THEN RAISE EXCEPTION 'a pace from five days'; END IF;
 PERFORM set_odometer(me,car,84000);
 SELECT * INTO o FROM car_odometer(car);
 IF o.km<>84000 OR o.read_on<>t OR o.per_day<>40 THEN RAISE EXCEPTION 'wrong pace: %',o; END IF;

 -- The reminder follows the newest work of its kind
 SELECT * INTO r FROM car_reminders WHERE vehicle_id=car AND topic='oil';
 IF r.due_km<>85000 OR r.due_on<>(t-100+interval '6 months')::date THEN RAISE EXCEPTION 'wrong reminder: %',r; END IF;
 e2:=add_car_entry(me,car,'oil','','new filter too',t,84000,NULL,5000,NULL);
 PERFORM add_car_entry(me,car,'oil','','written down late',t-300,70000,NULL,10000,NULL);
 SELECT * INTO r FROM car_reminders WHERE vehicle_id=car AND topic='oil';
 IF r.due_km<>89000 OR r.due_on IS NOT NULL OR r.told<>'none' THEN RAISE EXCEPTION 'an old entry moved the reminder: %',r; END IF;
 PERFORM remove_car_entry(me,car,e2);
 SELECT * INTO r FROM car_reminders WHERE vehicle_id=car AND topic='oil';
 IF r.due_km<>85000 THEN RAISE EXCEPTION 'reminder did not fall back: %',r; END IF;
 -- Choosing no reminder ends it
 PERFORM add_car_entry(me,car,'oil','','',t,84000,NULL,NULL,NULL);
 IF EXISTS(SELECT 1 FROM car_reminders WHERE vehicle_id=car AND topic='oil') THEN RAISE EXCEPTION 'reminder stayed'; END IF;

 -- An odometer only goes up, and says which reading is in the way
 BEGIN PERFORM add_car_entry(me,car,'brakes','','',t-50,90000,NULL,NULL,NULL); RAISE EXCEPTION 'more than today'; EXCEPTION WHEN SQLSTATE 'AP009' THEN GET STACKED DIAGNOSTICS d=PG_EXCEPTION_DETAIL; END;
 IF (d::jsonb->>'km')<>'84000' THEN RAISE EXCEPTION 'wrong reading named: %',d; END IF;
 BEGIN PERFORM set_odometer(me,car,83000); RAISE EXCEPTION 'below written work'; EXCEPTION WHEN SQLSTATE 'AP009' THEN NULL; END;
 PERFORM set_odometer(me,car,840000); PERFORM set_odometer(me,car,84100);
 IF (SELECT km FROM car_odometer(car))<>84100 THEN RAISE EXCEPTION 'a slip of the finger stayed'; END IF;
 BEGIN PERFORM add_car_entry(me,car,'oil','','',t+1,NULL,NULL,NULL,NULL); RAISE EXCEPTION 'work from tomorrow'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

 -- Things of one's own keep apart by name; a paper's cost is written down
 PERFORM add_car_entry(me,second,'other','Horn','',t,NULL,1000,NULL,12); PERFORM add_car_entry(me,second,'other','Mirror','',t,NULL,NULL,NULL,6);
 IF (SELECT count(*) FROM car_reminders WHERE vehicle_id=second AND topic='other')<>2 THEN RAISE EXCEPTION 'one took the place of another'; END IF;
 PERFORM set_car_reminder(me,second,'insurance','',t+20,NULL,12,30000);
 IF (SELECT cost_minor FROM maintenance_records WHERE vehicle_id=second AND topic='insurance')<>30000 THEN RAISE EXCEPTION 'cost lost'; END IF;
 BEGIN PERFORM set_car_reminder(me,second,'insurance','',t,NULL,12,NULL); RAISE EXCEPTION 'a day that is gone'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

 -- One notice for a car, however much is due, and each state only once
 INSERT INTO push_subscriptions(account_id,endpoint,p256dh,auth,lang) VALUES(me,'https://push.example/book',repeat('A',87),repeat('A',22),'ar');
 n:=queue_due(ARRAY(SELECT id FROM car_reminders WHERE vehicle_id=second ORDER BY topic,label),ARRAY['soon','late','soon']);
 IF n<>1 OR (SELECT jsonb_array_length(detail) FROM push_deliveries WHERE notice='due')<>3 THEN RAISE EXCEPTION 'wrong notices: %',n; END IF;
 IF queue_due(ARRAY(SELECT id FROM car_reminders WHERE vehicle_id=second ORDER BY topic,label),ARRAY['soon','late','soon'])<>0 THEN RAISE EXCEPTION 'told twice'; END IF;
 IF queue_due(ARRAY(SELECT id FROM car_reminders WHERE vehicle_id=second AND told='late'),ARRAY['soon'])<>0 THEN RAISE EXCEPTION 'went back from late to soon'; END IF;

 -- Directory: suggestions wait, only an admin lists, and every change is recorded
 FOR n IN 1..5 LOOP PERFORM suggest_place(other,ARRAY['tow'],'Tow '||n,'beirut','Hamra','+9617012345'||n,true,false); END LOOP;
 BEGIN PERFORM suggest_place(other,ARRAY['tow'],'Tow 6','beirut','Hamra','+96170123456',true,false); RAISE EXCEPTION 'no end to suggestions'; EXCEPTION WHEN program_limit_exceeded THEN NULL; END;
 IF EXISTS(SELECT 1 FROM service_places WHERE state='listed' AND suggested_by=other) THEN RAISE EXCEPTION 'listed by itself'; END IF;
 SELECT id INTO p FROM service_places WHERE phone='+96170123451';
 BEGIN PERFORM save_place(other,p,ARRAY['tow'],'Mine','beirut','Hamra','+96170123451',true,true); RAISE EXCEPTION 'a customer listed a place'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM hide_place(other,p); RAISE EXCEPTION 'a customer hid a place'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 INSERT INTO admins(account_id,name,expires_at) VALUES(boss,'Boss',now()+interval '1 day');
 PERFORM save_place(boss,p,ARRAY['tow','battery'],'Tow one','beirut','Hamra','+96170123451',true,true);
 INSERT INTO place_reports(place_id,account_id,reason) VALUES(p,me,'closed');
 PERFORM save_place(boss,p,ARRAY['tow'],'Tow one','beirut','Hamra','+96170123451',true,true);
 IF EXISTS(SELECT 1 FROM place_reports WHERE place_id=p) THEN RAISE EXCEPTION 'report outlived the call'; END IF;
 BEGIN PERFORM save_place(boss,NULL,ARRAY['tow'],'Twin','beirut','Hamra','+96170123452',true,true); RAISE EXCEPTION 'one number twice'; EXCEPTION WHEN SQLSTATE 'AP008' THEN NULL; END;
 PERFORM hide_place(boss,p);
 IF (SELECT array_agg(action ORDER BY id) FROM admin_actions WHERE actor_id=boss)<>ARRAY['place_listed','place_listed','place_hidden'] THEN RAISE EXCEPTION 'not on record'; END IF;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
