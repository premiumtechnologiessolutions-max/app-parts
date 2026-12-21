BEGIN;
CREATE TABLE roadside_assessments(
 id uuid PRIMARY KEY, assignment_id uuid NOT NULL REFERENCES roadside_assignments(id),
 actor_id uuid NOT NULL REFERENCES accounts(id),
 findings text NOT NULL CHECK(length(trim(findings)) BETWEEN 1 AND 4000),
 recommendation text NOT NULL CHECK(length(trim(recommendation)) BETWEEN 1 AND 4000),
 safety_state text NOT NULL CHECK(safety_state IN ('unknown','unsafe','safe_to_service')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX roadside_assessment_assignment_idx ON roadside_assessments(assignment_id,created_at DESC,id);
CREATE FUNCTION record_roadside_assessment(p_id uuid,p_assignment uuid,p_actor uuid,p_version integer,p_findings text,p_recommendation text,p_safety text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; rid uuid;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF a.technician_id IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts ac JOIN memberships m ON m.account_id=ac.id JOIN organizations o ON o.id=m.organization_id JOIN roadside_provider_profiles p ON p.organization_id=o.id WHERE ac.id=p_actor AND ac.status='active' AND o.id=a.organization_id AND o.status='active' AND p.verification_state='verified' AND m.role=CASE WHEN r.category='tow' THEN 'tow' ELSE 'mechanic' END FOR SHARE OF ac,m,o,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 IF r.state<>'arrived' OR a.ended_at IS NOT NULL OR a.accepted_at IS NULL OR r.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'assessment conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO roadside_assessments(id,assignment_id,actor_id,findings,recommendation,safety_state) VALUES(p_id,p_assignment,p_actor,p_findings,p_recommendation,p_safety);
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION record_roadside_assessment(uuid,uuid,uuid,integer,text,text,text) FROM PUBLIC;
COMMIT;
