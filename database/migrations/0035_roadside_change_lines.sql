BEGIN;
CREATE TABLE roadside_change_lines(
 change_id uuid NOT NULL REFERENCES roadside_change_orders(id),
 line_no integer NOT NULL CHECK(line_no BETWEEN 1 AND 50),
 kind text NOT NULL CHECK(kind IN ('part','labor','travel','diagnostic')),
 description text NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 500),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100),
 unit_minor bigint NOT NULL CHECK(unit_minor>=0),
 PRIMARY KEY(change_id,line_no)
);
CREATE TRIGGER change_line_immutable BEFORE UPDATE OR DELETE ON roadside_change_lines FOR EACH ROW EXECUTE FUNCTION guard_roadside_change_record();
CREATE FUNCTION create_roadside_change(p_id uuid,p_assignment uuid,p_actor uuid,p_version integer,p_assessment uuid,p_scope text,p_lines jsonb,p_event uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; e roadside_service_executions%ROWTYPE; rid uuid; curr text; total numeric;
BEGIN
 SELECT request_id INTO rid FROM roadside_assignments WHERE id=p_assignment;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=p_assignment FOR UPDATE;
 IF a.technician_id IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts ac JOIN memberships m ON m.account_id=ac.id JOIN organizations o ON o.id=m.organization_id JOIN roadside_provider_profiles p ON p.organization_id=o.id WHERE ac.id=p_actor AND ac.status='active' AND o.id=a.organization_id AND o.status='active' AND p.verification_state='verified' AND m.role=CASE WHEN r.category='tow' THEN 'tow' ELSE 'mechanic' END FOR SHARE OF ac,m,o,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO e FROM roadside_service_executions WHERE assignment_id=p_assignment FOR UPDATE;
 IF NOT FOUND OR r.state<>'arrived' OR a.ended_at IS NOT NULL OR r.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'change conflict' USING ERRCODE='40001'; END IF;
 IF NOT EXISTS(SELECT 1 FROM roadside_assessments s WHERE s.id=p_assessment AND s.assignment_id=p_assignment AND s.safety_state='safe_to_service' AND NOT EXISTS(SELECT 1 FROM roadside_assessments n WHERE n.assignment_id=p_assignment AND (n.created_at,n.id)>(s.created_at,s.id))) THEN RAISE EXCEPTION 'assessment conflict' USING ERRCODE='40001'; END IF;
 SELECT currency INTO curr FROM roadside_quote_decisions WHERE quote_id=e.quote_id AND decision='approved';
 IF NOT FOUND THEN RAISE EXCEPTION 'primary approval missing' USING ERRCODE='40001'; END IF;
 IF p_lines IS NULL OR jsonb_typeof(p_lines)<>'array' THEN RAISE EXCEPTION 'invalid lines' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_lines) NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'invalid lines' USING ERRCODE='22023'; END IF;
 SELECT sum((l->>'quantity')::integer::numeric*(l->>'unitMinor')::bigint) INTO total FROM jsonb_array_elements(p_lines) l;
 IF total IS NULL OR total<0 OR total>9223372036854775807 THEN RAISE EXCEPTION 'invalid total' USING ERRCODE='22023'; END IF;
 INSERT INTO roadside_change_orders(id,assignment_id,assessment_id,created_by,currency,scope,amount_minor,expires_at) VALUES(p_id,p_assignment,p_assessment,p_actor,curr,p_scope,total::bigint,clock_timestamp()+interval '30 minutes');
 INSERT INTO roadside_change_lines(change_id,line_no,kind,description,quantity,unit_minor) SELECT p_id,ord::integer,l->>'kind',l->>'description',(l->>'quantity')::integer,(l->>'unitMinor')::bigint FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS x(l,ord);
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.change_offered',jsonb_build_object('changeId',p_id));
 RETURN p_id;
END $$;
REVOKE EXECUTE ON FUNCTION create_roadside_change(uuid,uuid,uuid,integer,uuid,text,jsonb,uuid) FROM PUBLIC;
COMMIT;
