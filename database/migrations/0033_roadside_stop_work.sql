BEGIN;
ALTER TABLE roadside_service_executions ADD COLUMN stopped_at timestamptz, ADD COLUMN stopped_by uuid REFERENCES accounts(id), ADD COLUMN stop_reason text CHECK(length(trim(stop_reason)) BETWEEN 1 AND 2000), ADD CHECK ((stopped_at IS NULL AND stopped_by IS NULL AND stop_reason IS NULL) OR (stopped_at IS NOT NULL AND stopped_by IS NOT NULL AND stop_reason IS NOT NULL));
CREATE FUNCTION stop_roadside_service(p_assignment uuid,p_actor uuid,p_version integer,p_reason text,p_event uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; e roadside_service_executions%ROWTYPE; rid uuid;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF p_actor IS NULL OR (p_actor IS DISTINCT FROM a.technician_id AND p_actor IS DISTINCT FROM r.customer_id) THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts WHERE id=p_actor AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM roadside_service_executions WHERE assignment_id=p_assignment FOR UPDATE;
 IF NOT FOUND OR r.state<>'arrived' OR a.ended_at IS NOT NULL OR e.stopped_at IS NOT NULL OR r.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'stop conflict' USING ERRCODE='40001'; END IF;
 IF p_reason IS NULL OR length(trim(p_reason)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'invalid reason' USING ERRCODE='22023'; END IF;
 UPDATE roadside_service_executions SET stopped_at=clock_timestamp(),stopped_by=p_actor,stop_reason=trim(p_reason) WHERE assignment_id=p_assignment;
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.service_stopped',jsonb_build_object('assignmentId',p_assignment,'version',r.version+1));
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION stop_roadside_service(uuid,uuid,integer,text,uuid) FROM PUBLIC;
COMMIT;
