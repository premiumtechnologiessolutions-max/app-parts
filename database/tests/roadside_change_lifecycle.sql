BEGIN;
DO $$
DECLARE customer uuid:=gen_random_uuid(); tech uuid:=gen_random_uuid(); org uuid:=gen_random_uuid();
 rid uuid:=gen_random_uuid(); aid uuid:=gen_random_uuid(); initial uuid:=gen_random_uuid();
 safe_check uuid:=gen_random_uuid(); qid uuid:=gen_random_uuid();
 approved uuid:=gen_random_uuid(); withdrawn uuid:=gen_random_uuid(); expired uuid:=gen_random_uuid(); v int:=0;
 line_items jsonb:='[{"kind":"labor","description":"Synthetic extra scope","quantity":1,"unitMinor":500}]'::jsonb;
BEGIN
 INSERT INTO accounts(id) VALUES(customer),(tech);
 INSERT INTO organizations(id,name,status) VALUES(org,'Synthetic change provider','active');
 INSERT INTO memberships VALUES(tech,org,'mechanic');
 INSERT INTO roadside_provider_profiles(organization_id,verification_state,coverage_latitude,coverage_longitude,radius_km)
 VALUES(org,'verified',0,0,5);
 INSERT INTO roadside_requests(id,customer_id,category,description,latitude,longitude,location_consent_at,state,request_key)
 VALUES(rid,customer,'battery','Synthetic request',0,0,clock_timestamp(),'arrived',gen_random_uuid());
 INSERT INTO roadside_assignments(id,request_id,organization_id,technician_id,accepted_at,arrived_at)
 VALUES(aid,rid,org,tech,clock_timestamp(),clock_timestamp());
 v:=record_roadside_assessment(initial,aid,tech,v,'Safe','Inspect','safe_to_service');
 INSERT INTO roadside_quotes(id,assessment_id,currency,created_by,expires_at)
 VALUES(qid,initial,'USD',tech,clock_timestamp()+interval '10 minutes');
 INSERT INTO roadside_quote_lines VALUES(qid,1,'diagnostic','Initial service',1,2000);
 v:=publish_roadside_quote(qid,tech,v);
 PERFORM decide_roadside_quote(qid,customer,v,'approved','USD',2000,gen_random_uuid()); v:=v+1;
 v:=start_roadside_service(aid,tech,qid,v,gen_random_uuid());
 PERFORM create_roadside_change(approved,aid,tech,v,initial,'Extra scope',line_items,gen_random_uuid()); v:=v+1;
 IF decide_roadside_change(approved,customer,v,'approved','USD',500,gen_random_uuid())<>'approved' THEN RAISE EXCEPTION 'change decision missing'; END IF; v:=v+1;
 BEGIN
   PERFORM close_roadside_change(approved,tech,v,'withdrawn',gen_random_uuid());
   RAISE EXCEPTION 'Approved change withdrawn';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 v:=stop_roadside_service(aid,tech,v,'Review scope',gen_random_uuid());
 PERFORM pg_sleep(0.002);
 v:=record_roadside_assessment(safe_check,aid,tech,v,'Safe','Review scope','safe_to_service');
 PERFORM create_roadside_change(withdrawn,aid,tech,v,safe_check,'Proposed extra',line_items,gen_random_uuid()); v:=v+1;
 BEGIN
   PERFORM resume_roadside_service(gen_random_uuid(),aid,tech,v,safe_check,gen_random_uuid());
   RAISE EXCEPTION 'Unresolved change failed to block resume';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
   PERFORM close_roadside_change(withdrawn,NULL,v,'expired',gen_random_uuid());
   RAISE EXCEPTION 'Unexpired change expired';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
   PERFORM close_roadside_change(withdrawn,customer,v,'withdrawn',gen_random_uuid());
   RAISE EXCEPTION 'Customer withdrew provider proposal';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 v:=close_roadside_change(withdrawn,tech,v,'withdrawn',gen_random_uuid());
 BEGIN
   PERFORM decide_roadside_change(withdrawn,customer,v,'approved','USD',500,gen_random_uuid());
   RAISE EXCEPTION 'Withdrawn change approved';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 -- Synthetic historical proposal, no wall-clock wait required.
 INSERT INTO roadside_change_orders(id,assignment_id,assessment_id,created_by,currency,scope,amount_minor,created_at,expires_at)
 VALUES(expired,aid,safe_check,tech,'USD','Expired fixture',500,clock_timestamp()-interval '2 hours',clock_timestamp()-interval '1 hour');
 INSERT INTO roadside_change_lines VALUES(expired,1,'labor','Synthetic expired item',1,500);
 PERFORM seal_roadside_change(expired);
 BEGIN
   PERFORM resume_roadside_service(gen_random_uuid(),aid,tech,v,safe_check,gen_random_uuid());
   RAISE EXCEPTION 'Expired but unclosed change failed to block resume';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 v:=close_roadside_change(expired,NULL,v,'expired',gen_random_uuid());
 BEGIN
   INSERT INTO roadside_change_decisions(change_id,customer_id,decision) VALUES(expired,customer,'approved');
   RAISE EXCEPTION 'Direct approval of closed proposal accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 v:=resume_roadside_service(gen_random_uuid(),aid,tech,v,safe_check,gen_random_uuid());
 IF EXISTS(SELECT 1 FROM roadside_service_executions WHERE assignment_id=aid AND stopped_at IS NOT NULL) THEN RAISE EXCEPTION 'Closed proposals did not unblock explicit safe resume'; END IF;
 IF (SELECT count(*) FROM roadside_change_closures WHERE change_id IN (withdrawn,expired))<>2 THEN RAISE EXCEPTION 'Missing terminal closure records'; END IF;
 IF (SELECT count(*) FROM outbox WHERE aggregate_id=rid AND event_type IN ('roadside.change_withdrawn','roadside.change_expired'))<>2 THEN RAISE EXCEPTION 'Missing closure events'; END IF;
END $$;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
