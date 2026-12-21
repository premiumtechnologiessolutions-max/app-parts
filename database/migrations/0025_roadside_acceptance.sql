BEGIN;
ALTER TABLE roadside_assignments ADD COLUMN accepted_at timestamptz;
ALTER TABLE roadside_assignments ADD COLUMN response_deadline timestamptz NOT NULL DEFAULT (clock_timestamp()+interval '5 minutes');
ALTER TABLE roadside_assignment_events DROP CONSTRAINT roadside_assignment_events_event_type_check;
ALTER TABLE roadside_assignment_events ADD CHECK(event_type IN ('assigned','released','accepted','declined','expired'));
CREATE FUNCTION respond_roadside_assignment(p_assignment uuid,p_actor uuid,p_version integer,p_accept boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; rid uuid; next_state text; event_name text;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF a.technician_id IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts ac JOIN memberships m ON m.account_id=ac.id JOIN organizations o ON o.id=m.organization_id WHERE ac.id=p_actor AND ac.status='active' AND o.id=a.organization_id AND o.status='active' AND m.role IN ('mechanic','tow') FOR SHARE OF ac,m,o;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 IF p_accept IS NULL OR r.state<>'assigned' OR r.version IS DISTINCT FROM p_version OR a.ended_at IS NOT NULL OR a.accepted_at IS NOT NULL OR a.response_deadline<=clock_timestamp() THEN RAISE EXCEPTION 'assignment conflict' USING ERRCODE='40001'; END IF;
 IF p_accept THEN
 UPDATE roadside_assignments SET accepted_at=clock_timestamp() WHERE id=p_assignment;
 next_state:='assigned'; event_name:='accepted';
 ELSE
 UPDATE roadside_assignments SET ended_at=clock_timestamp() WHERE id=p_assignment;
 next_state:='requested'; event_name:='declined';
 END IF;
 UPDATE roadside_requests SET state=next_state,version=version+1 WHERE id=rid;
 INSERT INTO roadside_assignment_events(request_id,version,actor_id,assignment_id,event_type) VALUES(rid,r.version+1,p_actor,p_assignment,event_name);
 RETURN event_name;
END $$;
REVOKE EXECUTE ON FUNCTION respond_roadside_assignment(uuid,uuid,integer,boolean) FROM PUBLIC;
COMMIT;
