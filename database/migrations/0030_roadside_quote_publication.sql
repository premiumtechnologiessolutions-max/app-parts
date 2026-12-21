BEGIN;
CREATE FUNCTION guard_roadside_quote_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE qstate text; qid uuid;
BEGIN
 qid:=CASE WHEN TG_OP='DELETE' THEN OLD.quote_id ELSE NEW.quote_id END;
 IF TG_OP='UPDATE' AND NEW.quote_id<>OLD.quote_id THEN RAISE EXCEPTION 'quote transfer forbidden'; END IF;
 SELECT state INTO qstate FROM roadside_quotes WHERE id=qid FOR UPDATE;
 IF qstate IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'quote lines sealed' USING ERRCODE='40001'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER roadside_quote_line_guard BEFORE INSERT OR UPDATE OR DELETE ON roadside_quote_lines FOR EACH ROW EXECUTE FUNCTION guard_roadside_quote_line();
CREATE FUNCTION publish_roadside_quote(p_quote uuid,p_actor uuid,p_version integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE q roadside_quotes%ROWTYPE; a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; aid uuid; rid uuid; total numeric;
BEGIN
 SELECT s.assignment_id,x.request_id INTO aid,rid FROM roadside_quotes q JOIN roadside_assessments s ON s.id=q.assessment_id JOIN roadside_assignments x ON x.id=s.assignment_id WHERE q.id=p_quote;
 IF NOT FOUND THEN RAISE EXCEPTION 'quote missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid FOR UPDATE;
 SELECT * INTO a FROM roadside_assignments WHERE id=aid FOR UPDATE;
 SELECT * INTO q FROM roadside_quotes WHERE id=p_quote FOR UPDATE;
 IF a.technician_id IS DISTINCT FROM p_actor OR q.created_by IS DISTINCT FROM p_actor THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM accounts ac JOIN memberships m ON m.account_id=ac.id JOIN organizations o ON o.id=m.organization_id JOIN roadside_provider_profiles p ON p.organization_id=o.id WHERE ac.id=p_actor AND ac.status='active' AND o.id=a.organization_id AND o.status='active' AND p.verification_state='verified' AND m.role=CASE WHEN r.category='tow' THEN 'tow' ELSE 'mechanic' END FOR SHARE OF ac,m,o,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 IF r.state<>'arrived' OR a.ended_at IS NOT NULL OR a.accepted_at IS NULL OR r.version IS DISTINCT FROM p_version OR q.state<>'draft' OR q.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'quote conflict' USING ERRCODE='40001'; END IF;
 IF NOT EXISTS(SELECT 1 FROM roadside_assessments s WHERE s.id=q.assessment_id AND s.assignment_id=aid AND s.safety_state='safe_to_service' AND NOT EXISTS(SELECT 1 FROM roadside_assessments newer WHERE newer.assignment_id=aid AND (newer.created_at,newer.id)>(s.created_at,s.id))) THEN RAISE EXCEPTION 'assessment not eligible' USING ERRCODE='40001'; END IF;
 SELECT sum(quantity::numeric*unit_minor) INTO total FROM roadside_quote_lines WHERE quote_id=p_quote;
 IF total IS NULL OR total>9223372036854775807 THEN RAISE EXCEPTION 'invalid total' USING ERRCODE='22023'; END IF;
 UPDATE roadside_quotes SET state='offered' WHERE id=p_quote;
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 RETURN r.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION publish_roadside_quote(uuid,uuid,integer) FROM PUBLIC;
COMMIT;
