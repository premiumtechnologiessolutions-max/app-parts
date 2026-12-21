BEGIN;
CREATE TABLE roadside_customer_releases(
 id uuid PRIMARY KEY,
 assignment_id uuid NOT NULL REFERENCES roadside_service_executions(assignment_id),
 assessment_id uuid NOT NULL REFERENCES roadside_assessments(id),
 stop_at timestamptz NOT NULL,
 customer_id uuid NOT NULL REFERENCES accounts(id),
 release_version integer NOT NULL CHECK(release_version>0),
 released_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(assignment_id,stop_at,release_version)
);
CREATE TRIGGER roadside_customer_release_immutable BEFORE UPDATE OR DELETE ON roadside_customer_releases
 FOR EACH ROW EXECUTE FUNCTION guard_roadside_change_record();
ALTER TABLE roadside_execution_resumptions ADD COLUMN customer_release_id uuid UNIQUE REFERENCES roadside_customer_releases(id);
-- A customer may reinforce or reassert a pause. Preserve the original stop
-- before replacing the current stop marker; an old consent cannot survive it.
CREATE TABLE roadside_stop_escalations(
 id uuid PRIMARY KEY,
 assignment_id uuid NOT NULL REFERENCES roadside_service_executions(assignment_id),
 previous_stop_at timestamptz NOT NULL,
 previous_stop_by uuid NOT NULL REFERENCES accounts(id),
 previous_stop_reason text NOT NULL,
 customer_id uuid NOT NULL REFERENCES accounts(id),
 new_stop_at timestamptz NOT NULL CHECK(new_stop_at>previous_stop_at),
 new_stop_reason text NOT NULL,
 UNIQUE(assignment_id,previous_stop_at)
);
CREATE TRIGGER roadside_stop_escalation_immutable BEFORE UPDATE OR DELETE ON roadside_stop_escalations
 FOR EACH ROW EXECUTE FUNCTION guard_roadside_change_record();
CREATE FUNCTION authorize_roadside_customer_release(p_id uuid,p_assignment uuid,p_actor uuid,p_version integer,p_assessment uuid,p_event uuid)
 RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; e roadside_service_executions%ROWTYPE; rid uuid;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF r.customer_id IS DISTINCT FROM p_actor OR a.technician_id=p_actor THEN
   RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM accounts WHERE id=p_actor AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM roadside_service_executions WHERE assignment_id=p_assignment FOR UPDATE;
 IF NOT FOUND OR e.stopped_at IS NULL OR e.stopped_by IS DISTINCT FROM p_actor
 OR r.state<>'arrived' OR a.ended_at IS NOT NULL OR a.accepted_at IS NULL OR r.version IS DISTINCT FROM p_version THEN
   RAISE EXCEPTION 'release conflict' USING ERRCODE='40001';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM roadside_assessments s WHERE s.id=p_assessment AND s.assignment_id=p_assignment
 AND s.safety_state='safe_to_service' AND s.created_at>e.stopped_at
 AND NOT EXISTS(SELECT 1 FROM roadside_assessments n WHERE n.assignment_id=p_assignment AND (n.created_at,n.id)>(s.created_at,s.id))) THEN
   RAISE EXCEPTION 'fresh assessment required' USING ERRCODE='40001';
 END IF;
 IF EXISTS(SELECT 1 FROM roadside_change_orders c LEFT JOIN roadside_change_decisions d ON d.change_id=c.id WHERE c.assignment_id=p_assignment AND d.change_id IS NULL) THEN
   RAISE EXCEPTION 'unresolved change proposal' USING ERRCODE='40001';
 END IF;
 INSERT INTO roadside_customer_releases(id,assignment_id,assessment_id,stop_at,customer_id,release_version)
 VALUES(p_id,p_assignment,p_assessment,e.stopped_at,p_actor,r.version+1);
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.customer_release_authorized',
 jsonb_build_object('assignmentId',p_assignment,'releaseId',p_id,'assessmentId',p_assessment,'version',r.version+1));
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION authorize_roadside_customer_release(uuid,uuid,uuid,integer,uuid,uuid) FROM PUBLIC;
CREATE OR REPLACE FUNCTION stop_roadside_service(p_assignment uuid,p_actor uuid,p_version integer,p_reason text,p_event uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; e roadside_service_executions%ROWTYPE; rid uuid; next_stop timestamptz; reasserted boolean;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF p_actor IS NULL OR (p_actor IS DISTINCT FROM a.technician_id AND p_actor IS DISTINCT FROM r.customer_id) THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts WHERE id=p_actor AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM roadside_service_executions WHERE assignment_id=p_assignment FOR UPDATE;
 IF NOT FOUND OR r.state<>'arrived' OR a.ended_at IS NOT NULL OR r.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'stop conflict' USING ERRCODE='40001'; END IF;
 IF p_reason IS NULL OR length(trim(p_reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'invalid reason' USING ERRCODE='22023'; END IF;
 reasserted:=e.stopped_at IS NOT NULL;
 next_stop:=clock_timestamp();
 IF reasserted THEN
   IF p_actor IS DISTINCT FROM r.customer_id THEN RAISE EXCEPTION 'stop conflict' USING ERRCODE='40001'; END IF;
   next_stop:=GREATEST(next_stop,e.stopped_at+interval '1 microsecond');
   INSERT INTO roadside_stop_escalations(id,assignment_id,previous_stop_at,previous_stop_by,previous_stop_reason,customer_id,new_stop_at,new_stop_reason)
   VALUES(p_event,p_assignment,e.stopped_at,e.stopped_by,e.stop_reason,p_actor,next_stop,trim(p_reason));
 END IF;
 UPDATE roadside_service_executions SET stopped_at=next_stop,stopped_by=p_actor,stop_reason=trim(p_reason) WHERE assignment_id=p_assignment;
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.service_stopped',jsonb_build_object('assignmentId',p_assignment,'version',r.version+1,'reasserted',reasserted));
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION stop_roadside_service(uuid,uuid,integer,text,uuid) FROM PUBLIC;
CREATE OR REPLACE FUNCTION resume_roadside_service(p_id uuid,p_assignment uuid,p_actor uuid,p_version integer,p_assessment uuid,p_event uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; e roadside_service_executions%ROWTYPE; rid uuid; release_id uuid;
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
 IF NOT EXISTS(SELECT 1 FROM roadside_assessments s WHERE s.id=p_assessment AND s.assignment_id=p_assignment AND s.safety_state='safe_to_service' AND s.created_at>e.stopped_at AND NOT EXISTS(SELECT 1 FROM roadside_assessments n WHERE n.assignment_id=p_assignment AND (n.created_at,n.id)>(s.created_at,s.id))) THEN RAISE EXCEPTION 'fresh assessment required' USING ERRCODE='40001'; END IF;
 IF EXISTS(SELECT 1 FROM roadside_change_orders c LEFT JOIN roadside_change_decisions d ON d.change_id=c.id WHERE c.assignment_id=p_assignment AND d.change_id IS NULL) THEN RAISE EXCEPTION 'unresolved change proposal' USING ERRCODE='40001'; END IF;
 IF e.stopped_by=r.customer_id THEN
   PERFORM 1 FROM accounts WHERE id=r.customer_id AND status='active' FOR SHARE;
   IF NOT FOUND OR p_actor=r.customer_id THEN RAISE EXCEPTION 'customer release required' USING ERRCODE='40001'; END IF;
   SELECT grant_row.id INTO release_id FROM roadside_customer_releases grant_row
   WHERE grant_row.assignment_id=p_assignment AND grant_row.assessment_id=p_assessment
   AND grant_row.stop_at=e.stopped_at AND grant_row.customer_id=r.customer_id AND grant_row.release_version=r.version;
   IF NOT FOUND THEN RAISE EXCEPTION 'customer release required' USING ERRCODE='40001'; END IF;
 END IF;
 INSERT INTO roadside_execution_resumptions(id,assignment_id,assessment_id,previous_stop_at,previous_stop_by,previous_stop_reason,resumed_by,customer_release_id)
 VALUES(p_id,p_assignment,p_assessment,e.stopped_at,e.stopped_by,e.stop_reason,p_actor,release_id);
 UPDATE roadside_service_executions SET stopped_at=NULL,stopped_by=NULL,stop_reason=NULL WHERE assignment_id=p_assignment;
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.service_resumed',jsonb_build_object('assignmentId',p_assignment,'resumptionId',p_id,'customerReleaseId',release_id));
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION resume_roadside_service(uuid,uuid,uuid,integer,uuid,uuid) FROM PUBLIC;
COMMIT;
