BEGIN;
CREATE TABLE roadside_service_executions(
 assignment_id uuid PRIMARY KEY REFERENCES roadside_assignments(id),
 quote_id uuid NOT NULL UNIQUE REFERENCES roadside_quote_decisions(quote_id),
 started_by uuid NOT NULL REFERENCES accounts(id),
 started_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION start_roadside_service(p_assignment uuid,p_actor uuid,p_quote uuid,p_version integer,p_event uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; rid uuid;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF a.technician_id IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts ac JOIN memberships m ON m.account_id=ac.id JOIN organizations o ON o.id=m.organization_id JOIN roadside_provider_profiles p ON p.organization_id=o.id WHERE ac.id=p_actor AND ac.status='active' AND o.id=a.organization_id AND o.status='active' AND p.verification_state='verified' AND m.role=CASE WHEN r.category='tow' THEN 'tow' ELSE 'mechanic' END FOR SHARE OF ac,m,o,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 IF r.state<>'arrived' OR a.ended_at IS NOT NULL OR a.accepted_at IS NULL OR r.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'execution conflict' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM roadside_quotes q JOIN roadside_quote_decisions d ON d.quote_id=q.id JOIN roadside_assessments s ON s.id=q.assessment_id WHERE q.id=p_quote AND q.state='approved' AND d.decision='approved' AND d.customer_id=r.customer_id AND s.assignment_id=p_assignment AND s.safety_state='safe_to_service' AND NOT EXISTS(SELECT 1 FROM roadside_assessments newer WHERE newer.assignment_id=p_assignment AND (newer.created_at,newer.id)>(s.created_at,s.id)) FOR SHARE OF q,d,s;
 IF NOT FOUND THEN RAISE EXCEPTION 'approved current scope required' USING ERRCODE='40001'; END IF;
 INSERT INTO roadside_service_executions(assignment_id,quote_id,started_by) VALUES(p_assignment,p_quote,p_actor);
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.service_started',jsonb_build_object('assignmentId',p_assignment,'quoteId',p_quote));
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION start_roadside_service(uuid,uuid,uuid,integer,uuid) FROM PUBLIC;
COMMIT;
