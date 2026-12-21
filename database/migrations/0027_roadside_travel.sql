BEGIN;
ALTER TABLE roadside_assignment_events DROP CONSTRAINT roadside_assignment_events_event_type_check;
ALTER TABLE roadside_assignment_events ADD CHECK(event_type IN ('assigned','released','accepted','declined','expired','en_route','arrived'));
ALTER TABLE roadside_assignments ADD COLUMN departed_at timestamptz, ADD COLUMN arrived_at timestamptz;
CREATE FUNCTION advance_roadside_travel(p_assignment uuid,p_actor uuid,p_version integer,p_next text,p_event uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; rid uuid;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF a.technician_id IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts ac JOIN memberships m ON m.account_id=ac.id JOIN organizations o ON o.id=m.organization_id JOIN roadside_provider_profiles p ON p.organization_id=o.id WHERE ac.id=p_actor AND ac.status='active' AND o.id=a.organization_id AND o.status='active' AND p.verification_state='verified' AND m.role=CASE WHEN r.category='tow' THEN 'tow' ELSE 'mechanic' END FOR SHARE OF ac,m,o,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 IF a.ended_at IS NOT NULL OR a.accepted_at IS NULL OR r.version IS DISTINCT FROM p_version OR p_next IS NULL OR NOT ((r.state='assigned' AND p_next='en_route') OR (r.state='en_route' AND p_next='arrived')) THEN RAISE EXCEPTION 'transition conflict' USING ERRCODE='40001'; END IF;
 UPDATE roadside_assignments SET departed_at=CASE WHEN p_next='en_route' THEN clock_timestamp() ELSE departed_at END, arrived_at=CASE WHEN p_next='arrived' THEN clock_timestamp() ELSE arrived_at END WHERE id=p_assignment;
 UPDATE roadside_requests SET state=p_next,version=version+1 WHERE id=rid;
 INSERT INTO roadside_assignment_events(request_id,version,actor_id,assignment_id,event_type) VALUES(rid,r.version+1,p_actor,p_assignment,p_next);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.'||p_next,jsonb_build_object('assignmentId',p_assignment,'version',r.version+1));
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION advance_roadside_travel(uuid,uuid,integer,text,uuid) FROM PUBLIC;
COMMIT;
