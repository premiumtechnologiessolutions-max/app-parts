BEGIN;
-- All IDs and observations are synthetic; rollback leaves no customer data.
DO $$
DECLARE customer uuid:=gen_random_uuid(); tech uuid:=gen_random_uuid();
 other_actor uuid:=gen_random_uuid(); org uuid:=gen_random_uuid();
 request_id uuid:=gen_random_uuid(); assignment uuid:=gen_random_uuid();
 initial_assessment uuid:=gen_random_uuid(); quote uuid:=gen_random_uuid();
 unsafe_check uuid:=gen_random_uuid(); fresh_check uuid:=gen_random_uuid();
 unknown_check uuid:=gen_random_uuid(); after_customer_check uuid:=gen_random_uuid();
 stop_at timestamptz; preserved_stop timestamptz; v integer:=0;
 release1 uuid:=gen_random_uuid(); release2 uuid:=gen_random_uuid(); release3 uuid:=gen_random_uuid();
 rechecked uuid:=gen_random_uuid(); latest uuid:=gen_random_uuid(); escalation uuid:=gen_random_uuid();
 tech_stop_at timestamptz; resumption uuid:=gen_random_uuid();
BEGIN
 INSERT INTO accounts(id) VALUES(customer),(tech),(other_actor);
 INSERT INTO organizations(id,name,status) VALUES(org,'Synthetic roadside fixture','active');
 INSERT INTO memberships(account_id,organization_id,role) VALUES(tech,org,'mechanic');
 INSERT INTO roadside_provider_profiles(organization_id,verification_state,coverage_latitude,coverage_longitude,radius_km)
 VALUES(org,'verified',0,0,10);
 INSERT INTO roadside_requests(id,customer_id,category,description,latitude,longitude,location_consent_at,state,request_key)
 VALUES(request_id,customer,'battery','Synthetic request',0,0,clock_timestamp(),'arrived',gen_random_uuid());
 INSERT INTO roadside_assignments(id,request_id,organization_id,technician_id,accepted_at,departed_at,arrived_at)
 VALUES(assignment,request_id,org,tech,clock_timestamp(),clock_timestamp(),clock_timestamp());
 v:=record_roadside_assessment(initial_assessment,assignment,tech,v,'Initial finding','Inspect','safe_to_service');
 INSERT INTO roadside_quotes(id,assessment_id,currency,created_by,expires_at)
 VALUES(quote,initial_assessment,'USD',tech,clock_timestamp()+interval '10 minutes');
 INSERT INTO roadside_quote_lines VALUES(quote,1,'diagnostic','Diagnostic service',1,2000);
 v:=publish_roadside_quote(quote,tech,v);
 PERFORM decide_roadside_quote(quote,customer,v,'approved','USD',2000,gen_random_uuid());
 v:=v+1;
 v:=start_roadside_service(assignment,tech,quote,v,gen_random_uuid());
 BEGIN
   PERFORM record_roadside_assessment(gen_random_uuid(),assignment,other_actor,v,'x','x','unsafe');
   RAISE EXCEPTION 'Unauthorized reassessment accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM record_roadside_assessment(gen_random_uuid(),assignment,tech,v-1,'x','x','unsafe');
   RAISE EXCEPTION 'Stale reassessment accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF EXISTS(SELECT 1 FROM roadside_service_executions WHERE assignment_id=assignment AND stopped_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Rejected reassessment changed execution'; END IF;
 v:=record_roadside_assessment(unsafe_check,assignment,tech,v,'Unsafe condition','Stop','unsafe');
 SELECT stopped_at INTO stop_at FROM roadside_service_executions WHERE assignment_id=assignment;
 IF stop_at IS NULL THEN RAISE EXCEPTION 'Unsafe reassessment did not stop execution'; END IF;
 IF NOT EXISTS(SELECT 1 FROM outbox WHERE aggregate_id=request_id AND event_type='roadside.service_stopped'
 AND payload->>'assessmentId'=unsafe_check::text AND (payload->>'version')::int=v)
 THEN RAISE EXCEPTION 'Missing atomic stop event'; END IF;
 BEGIN
   PERFORM resume_roadside_service(gen_random_uuid(),assignment,tech,v,unsafe_check,gen_random_uuid());
   RAISE EXCEPTION 'Unsafe assessment allowed resume';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 -- A safe finding is necessary, but never sufficient to silently restart.
 PERFORM pg_sleep(0.002);
 v:=record_roadside_assessment(fresh_check,assignment,tech,v,'Safe now','Reassess scope','safe_to_service');
 IF NOT EXISTS(SELECT 1 FROM roadside_service_executions WHERE assignment_id=assignment AND stopped_at=stop_at)
 THEN RAISE EXCEPTION 'Safe assessment silently restarted work'; END IF;
 v:=resume_roadside_service(gen_random_uuid(),assignment,tech,v,fresh_check,gen_random_uuid());
 IF EXISTS(SELECT 1 FROM roadside_service_executions WHERE assignment_id=assignment AND stopped_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Explicit resume failed'; END IF;
 -- Customer stop must survive all future assessments, safe or otherwise.
 v:=stop_roadside_service(assignment,customer,v,'Customer stop',gen_random_uuid());
 SELECT stopped_at INTO preserved_stop FROM roadside_service_executions WHERE assignment_id=assignment;
 v:=record_roadside_assessment(unknown_check,assignment,tech,v,'Uncertain','Recheck','unknown');
 IF NOT EXISTS(SELECT 1 FROM roadside_service_executions WHERE assignment_id=assignment AND stopped_by=customer AND stopped_at=preserved_stop AND stop_reason='Customer stop')
 THEN RAISE EXCEPTION 'Customer stop overwritten'; END IF;
 PERFORM pg_sleep(0.002);
 v:=record_roadside_assessment(after_customer_check,assignment,tech,v,'Safe','Review','safe_to_service');
 BEGIN
   PERFORM resume_roadside_service(gen_random_uuid(),assignment,tech,v,after_customer_check,gen_random_uuid());
   RAISE EXCEPTION 'Customer stop bypassed';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF (SELECT count(*) FROM outbox WHERE aggregate_id=request_id AND event_type='roadside.service_stopped')<>2
 THEN RAISE EXCEPTION 'Duplicate or missing stop event'; END IF;
 -- Explicit customer consent is versioned, scope-bound and does not restart.
 BEGIN
   PERFORM authorize_roadside_customer_release(gen_random_uuid(),assignment,tech,v,after_customer_check,gen_random_uuid());
   RAISE EXCEPTION 'Technician could impersonate customer';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM authorize_roadside_customer_release(gen_random_uuid(),assignment,customer,v-1,after_customer_check,gen_random_uuid());
   RAISE EXCEPTION 'Stale grant accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
   PERFORM authorize_roadside_customer_release(gen_random_uuid(),assignment,customer,v,fresh_check,gen_random_uuid());
   RAISE EXCEPTION 'Old assessment accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 v:=authorize_roadside_customer_release(release1,assignment,customer,v,after_customer_check,gen_random_uuid());
 IF NOT EXISTS(SELECT 1 FROM roadside_service_executions WHERE assignment_id=assignment AND stopped_at=preserved_stop)
 THEN RAISE EXCEPTION 'Grant silently resumed'; END IF;
 -- Owner may reassert the hold while already stopped, invalidating old consent.
 v:=stop_roadside_service(assignment,customer,v,'Keep stopped',escalation);
 IF NOT EXISTS(SELECT 1 FROM roadside_stop_escalations WHERE id=escalation AND previous_stop_at=preserved_stop AND previous_stop_by=customer)
 THEN RAISE EXCEPTION 'Prior customer stop not preserved'; END IF;
 PERFORM pg_sleep(0.002);
 v:=record_roadside_assessment(rechecked,assignment,tech,v,'Safe','Review again','safe_to_service');
 BEGIN
   PERFORM resume_roadside_service(gen_random_uuid(),assignment,tech,v,rechecked,gen_random_uuid());
   RAISE EXCEPTION 'Reasserted customer stop bypassed';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 v:=authorize_roadside_customer_release(release2,assignment,customer,v,rechecked,gen_random_uuid());
 PERFORM pg_sleep(0.002);
 v:=record_roadside_assessment(latest,assignment,tech,v,'Updated safe assessment','Review again','safe_to_service');
 BEGIN
   PERFORM resume_roadside_service(gen_random_uuid(),assignment,tech,v,latest,gen_random_uuid());
   RAISE EXCEPTION 'Stale consent bypassed';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 v:=authorize_roadside_customer_release(release3,assignment,customer,v,latest,gen_random_uuid());
 v:=resume_roadside_service(resumption,assignment,tech,v,latest,gen_random_uuid());
 IF NOT EXISTS(SELECT 1 FROM roadside_execution_resumptions WHERE id=resumption AND customer_release_id=release3)
 THEN RAISE EXCEPTION 'Resumption not linked to exact customer release'; END IF;
 IF EXISTS(SELECT 1 FROM roadside_service_executions WHERE assignment_id=assignment AND stopped_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Authorized resumption did not clear stop'; END IF;
 -- Unknown on running execution fails closed; customer can reinforce technician pause.
 v:=record_roadside_assessment(gen_random_uuid(),assignment,tech,v,'Unknown condition','Stop','unknown');
 SELECT stopped_at INTO tech_stop_at FROM roadside_service_executions WHERE assignment_id=assignment;
 IF tech_stop_at IS NULL THEN RAISE EXCEPTION 'Unknown safety did not pause execution'; END IF;
 v:=stop_roadside_service(assignment,customer,v,'Customer reinforces safety hold',gen_random_uuid());
 IF NOT EXISTS(SELECT 1 FROM roadside_stop_escalations WHERE assignment_id=assignment AND previous_stop_at=tech_stop_at AND previous_stop_by=tech)
 OR NOT EXISTS(SELECT 1 FROM roadside_service_executions WHERE assignment_id=assignment AND stopped_by=customer)
 THEN RAISE EXCEPTION 'Customer could not reinforce technician stop'; END IF;
END $$;
ROLLBACK;
