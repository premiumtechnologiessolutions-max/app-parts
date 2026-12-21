BEGIN;
CREATE TABLE roadside_change_closures(
 change_id uuid PRIMARY KEY REFERENCES roadside_change_orders(id),
 closure_kind text NOT NULL CHECK(closure_kind IN ('expired','withdrawn')),
 actor_id uuid REFERENCES accounts(id),
 closed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK ((closure_kind='expired' AND actor_id IS NULL) OR (closure_kind='withdrawn' AND actor_id IS NOT NULL))
);
CREATE TRIGGER roadside_change_closure_immutable BEFORE UPDATE OR DELETE ON roadside_change_closures
 FOR EACH ROW EXECUTE FUNCTION guard_roadside_change_record();
-- Terminal records are mutually exclusive. Serialize even privileged writes
-- to the decision/closure tables on the same sealed proposal row.
CREATE FUNCTION guard_roadside_change_closure_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE proposal roadside_change_orders%ROWTYPE;
BEGIN
 SELECT * INTO proposal FROM roadside_change_orders WHERE id=NEW.change_id FOR UPDATE;
 IF NOT FOUND OR NOT proposal.sealed OR EXISTS(SELECT 1 FROM roadside_change_decisions WHERE change_id=NEW.change_id)
 THEN RAISE EXCEPTION 'change closure conflict' USING ERRCODE='40001'; END IF;
 IF NEW.closure_kind='expired' AND proposal.expires_at>clock_timestamp()
 THEN RAISE EXCEPTION 'change not expired' USING ERRCODE='40001'; END IF;
 IF NEW.closure_kind='withdrawn' AND NEW.actor_id IS DISTINCT FROM proposal.created_by
 THEN RAISE EXCEPTION 'withdrawal actor conflict' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER roadside_change_closure_insert_guard BEFORE INSERT ON roadside_change_closures
 FOR EACH ROW EXECUTE FUNCTION guard_roadside_change_closure_insert();
CREATE OR REPLACE FUNCTION require_sealed_change_decision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE proposal roadside_change_orders%ROWTYPE;
BEGIN
 SELECT * INTO proposal FROM roadside_change_orders WHERE id=NEW.change_id FOR UPDATE;
 IF NOT FOUND OR NOT proposal.sealed OR EXISTS(SELECT 1 FROM roadside_change_closures WHERE change_id=NEW.change_id)
 THEN RAISE EXCEPTION 'unavailable change' USING ERRCODE='40001'; END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION close_roadside_change(p_change uuid,p_actor uuid,p_version integer,p_kind text,p_event uuid)
 RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; c roadside_change_orders%ROWTYPE; aid uuid; rid uuid;
BEGIN
 SELECT x.assignment_id,assigned.request_id INTO aid,rid FROM roadside_change_orders x JOIN roadside_assignments assigned ON assigned.id=x.assignment_id WHERE x.id=p_change;
 IF NOT FOUND THEN RAISE EXCEPTION 'change missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=aid FOR UPDATE;
 SELECT * INTO c FROM roadside_change_orders WHERE id=p_change FOR UPDATE;
 IF p_kind IS NULL OR p_kind NOT IN ('expired','withdrawn') THEN RAISE EXCEPTION 'invalid closure kind' USING ERRCODE='22023'; END IF;
 IF p_kind='withdrawn' THEN
   IF p_actor IS NULL OR a.technician_id IS DISTINCT FROM p_actor OR c.created_by IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
   PERFORM 1 FROM accounts WHERE id=p_actor AND status='active' FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 ELSE
   IF p_actor IS NOT NULL THEN RAISE EXCEPTION 'system expiry required' USING ERRCODE='42501'; END IF;
   IF c.expires_at>clock_timestamp() THEN RAISE EXCEPTION 'change not expired' USING ERRCODE='40001'; END IF;
 END IF;
 IF r.state<>'arrived' OR a.ended_at IS NOT NULL OR r.version IS DISTINCT FROM p_version OR NOT c.sealed
 OR EXISTS(SELECT 1 FROM roadside_change_decisions WHERE change_id=p_change)
 OR EXISTS(SELECT 1 FROM roadside_change_closures WHERE change_id=p_change)
 THEN RAISE EXCEPTION 'change closure conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO roadside_change_closures(change_id,closure_kind,actor_id) VALUES(p_change,p_kind,p_actor);
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.change_'||p_kind,
 jsonb_build_object('changeId',p_change,'version',r.version+1));
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION close_roadside_change(uuid,uuid,integer,text,uuid) FROM PUBLIC;
CREATE OR REPLACE FUNCTION decide_roadside_change(p_change uuid,p_customer uuid,p_version integer,p_decision text,p_currency text,p_total bigint,p_event uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE c roadside_change_orders%ROWTYPE; d roadside_change_decisions%ROWTYPE; a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; aid uuid; rid uuid; total numeric; approved_total numeric;
BEGIN
 SELECT x.assignment_id,assigned.request_id INTO aid,rid FROM roadside_change_orders x JOIN roadside_assignments assigned ON assigned.id=x.assignment_id WHERE x.id=p_change;
 IF NOT FOUND THEN RAISE EXCEPTION 'change missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid AND customer_id=p_customer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'change missing' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM accounts WHERE id=p_customer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM roadside_assignments WHERE id=aid FOR UPDATE;
 SELECT * INTO c FROM roadside_change_orders WHERE id=p_change FOR UPDATE;
 IF EXISTS(SELECT 1 FROM roadside_change_closures WHERE change_id=p_change) THEN RAISE EXCEPTION 'change closed' USING ERRCODE='40001'; END IF;
 IF c.currency IS DISTINCT FROM p_currency OR c.amount_minor IS DISTINCT FROM p_total THEN RAISE EXCEPTION 'price conflict' USING ERRCODE='40001'; END IF;
 SELECT * INTO d FROM roadside_change_decisions WHERE change_id=p_change;
 IF FOUND THEN
 IF d.decision IS DISTINCT FROM p_decision THEN RAISE EXCEPTION 'decision conflict' USING ERRCODE='40001'; END IF;
 RETURN d.decision;
 END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('approved','declined') OR r.state<>'arrived' OR a.ended_at IS NOT NULL OR r.version IS DISTINCT FROM p_version OR c.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'change conflict' USING ERRCODE='40001'; END IF;
 SELECT sum(quantity::numeric*unit_minor) INTO total FROM roadside_change_lines WHERE change_id=p_change;
 IF total IS DISTINCT FROM c.amount_minor::numeric THEN RAISE EXCEPTION 'line total conflict' USING ERRCODE='40001'; END IF;
 IF p_decision='approved' THEN
 IF NOT EXISTS(SELECT 1 FROM roadside_assessments s WHERE s.id=c.assessment_id AND s.assignment_id=aid AND s.safety_state='safe_to_service' AND NOT EXISTS(SELECT 1 FROM roadside_assessments n WHERE n.assignment_id=aid AND (n.created_at,n.id)>(s.created_at,s.id))) THEN RAISE EXCEPTION 'assessment conflict' USING ERRCODE='40001'; END IF;
 SELECT q.total_minor::numeric INTO approved_total FROM roadside_service_executions e JOIN roadside_quote_decisions q ON q.quote_id=e.quote_id WHERE e.assignment_id=aid AND q.decision='approved' AND q.currency=c.currency;
 IF NOT FOUND THEN RAISE EXCEPTION 'primary approval missing' USING ERRCODE='40001'; END IF;
 SELECT approved_total+COALESCE(sum(x.amount_minor::numeric),0)+total INTO approved_total FROM roadside_change_orders x JOIN roadside_change_decisions y ON y.change_id=x.id WHERE x.assignment_id=aid AND y.decision='approved';
 IF approved_total>9223372036854775807 THEN RAISE EXCEPTION 'authorization overflow' USING ERRCODE='22023'; END IF;
 END IF;
 INSERT INTO roadside_change_decisions(change_id,customer_id,decision) VALUES(p_change,p_customer,p_decision);
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.change_'||p_decision,jsonb_build_object('changeId',p_change));
 RETURN p_decision;
END $$;
REVOKE EXECUTE ON FUNCTION decide_roadside_change(uuid,uuid,integer,text,text,bigint,uuid) FROM PUBLIC;
CREATE OR REPLACE FUNCTION authorize_roadside_customer_release(p_id uuid,p_assignment uuid,p_actor uuid,p_version integer,p_assessment uuid,p_event uuid)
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
 IF EXISTS(SELECT 1 FROM roadside_change_orders c LEFT JOIN roadside_change_decisions d ON d.change_id=c.id LEFT JOIN roadside_change_closures cl ON cl.change_id=c.id WHERE c.assignment_id=p_assignment AND d.change_id IS NULL AND cl.change_id IS NULL) THEN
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
 IF EXISTS(SELECT 1 FROM roadside_change_orders c LEFT JOIN roadside_change_decisions d ON d.change_id=c.id LEFT JOIN roadside_change_closures cl ON cl.change_id=c.id WHERE c.assignment_id=p_assignment AND d.change_id IS NULL AND cl.change_id IS NULL) THEN RAISE EXCEPTION 'unresolved change proposal' USING ERRCODE='40001'; END IF;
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
