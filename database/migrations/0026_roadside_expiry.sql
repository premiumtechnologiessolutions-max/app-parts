BEGIN;
ALTER TABLE roadside_assignment_events ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE roadside_assignment_events ADD CHECK(actor_id IS NOT NULL OR event_type='expired');
CREATE INDEX roadside_response_due ON roadside_assignments(response_deadline,id) WHERE ended_at IS NULL AND accepted_at IS NULL;
CREATE FUNCTION expire_roadside_assignment(p_assignment uuid,p_event uuid) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; rid uuid;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF NOT FOUND OR r.state<>'assigned' OR a.ended_at IS NOT NULL OR a.accepted_at IS NOT NULL OR a.response_deadline>clock_timestamp() THEN RETURN false; END IF;
 UPDATE roadside_assignments SET ended_at=clock_timestamp() WHERE id=p_assignment;
 UPDATE roadside_requests SET state='requested',version=version+1 WHERE id=rid;
 INSERT INTO roadside_assignment_events(request_id,version,actor_id,assignment_id,event_type) VALUES(rid,r.version+1,NULL,p_assignment,'expired');
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.assignment_expired',jsonb_build_object('assignmentId',p_assignment));
 RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION expire_roadside_assignment(uuid,uuid) FROM PUBLIC;
COMMIT;
