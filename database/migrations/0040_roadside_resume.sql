BEGIN;
CREATE TABLE roadside_execution_resumptions(
 id uuid PRIMARY KEY,
 assignment_id uuid NOT NULL REFERENCES roadside_service_executions(assignment_id),
 assessment_id uuid NOT NULL REFERENCES roadside_assessments(id),
 previous_stop_at timestamptz NOT NULL,
 previous_stop_by uuid NOT NULL REFERENCES accounts(id),
 previous_stop_reason text NOT NULL,
 resumed_by uuid NOT NULL REFERENCES accounts(id),
 resumed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(assignment_id,previous_stop_at)
);
CREATE TRIGGER execution_resumption_immutable BEFORE UPDATE OR DELETE ON roadside_execution_resumptions FOR EACH ROW EXECUTE FUNCTION guard_roadside_change_record();
CREATE FUNCTION resume_roadside_service(p_id uuid,p_assignment uuid,p_actor uuid,p_version integer,p_assessment uuid,p_event uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; e roadside_service_executions%ROWTYPE; rid uuid;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF a.technician_id IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts ac JOIN memberships m ON m.account_id=ac.id JOIN organizations o ON o.id=m.organization_id JOIN roadside_provider_profiles p ON p.organization_id=o.id WHERE ac.id=p_actor AND ac.status='active' AND o.id=a.organization_id AND o.status='active' AND p.verification_state='verified' AND m.role=CASE WHEN r.category='tow' THEN 'tow' ELSE 'mechanic' END FOR SHARE OF ac,m,o,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM roadside_service_executions WHERE assignment_id=p_assignment FOR UPDATE;
 IF NOT FOUND OR e.stopped_at IS NULL OR r.state<>'arrived' OR a.ended_at IS NOT NULL OR a.accepted_at IS NULL OR r.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'resume conflict' USING ERRCODE='40001'; END IF;
 -- Customer-requested stops require a separate customer release workflow.
 IF e.stopped_by=r.customer_id THEN RAISE EXCEPTION 'customer release required' USING ERRCODE='40001'; END IF;
 IF NOT EXISTS(SELECT 1 FROM roadside_assessments s WHERE s.id=p_assessment AND s.assignment_id=p_assignment AND s.safety_state='safe_to_service' AND s.created_at>e.stopped_at AND NOT EXISTS(SELECT 1 FROM roadside_assessments n WHERE n.assignment_id=p_assignment AND (n.created_at,n.id)>(s.created_at,s.id))) THEN RAISE EXCEPTION 'fresh assessment required' USING ERRCODE='40001'; END IF;
 IF EXISTS(SELECT 1 FROM roadside_change_orders c LEFT JOIN roadside_change_decisions d ON d.change_id=c.id WHERE c.assignment_id=p_assignment AND d.change_id IS NULL) THEN RAISE EXCEPTION 'unresolved change proposal' USING ERRCODE='40001'; END IF;
 INSERT INTO roadside_execution_resumptions(id,assignment_id,assessment_id,previous_stop_at,previous_stop_by,previous_stop_reason,resumed_by) VALUES(p_id,p_assignment,p_assessment,e.stopped_at,e.stopped_by,e.stop_reason,p_actor);
 UPDATE roadside_service_executions SET stopped_at=NULL,stopped_by=NULL,stop_reason=NULL WHERE assignment_id=p_assignment;
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.service_resumed',jsonb_build_object('assignmentId',p_assignment,'resumptionId',p_id));
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION resume_roadside_service(uuid,uuid,uuid,integer,uuid,uuid) FROM PUBLIC;
COMMIT;
