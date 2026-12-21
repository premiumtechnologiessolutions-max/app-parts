BEGIN;
-- Qualify join aliases distinctly from PL/pgSQL row variables.
CREATE OR REPLACE FUNCTION publish_roadside_quote(p_quote uuid,p_actor uuid,p_version integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE q roadside_quotes%ROWTYPE; a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; aid uuid; rid uuid; total numeric;
BEGIN
 SELECT s.assignment_id,x.request_id INTO aid,rid FROM roadside_quotes quoted JOIN roadside_assessments s ON s.id=quoted.assessment_id JOIN roadside_assignments x ON x.id=s.assignment_id WHERE quoted.id=p_quote;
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
CREATE OR REPLACE FUNCTION decide_roadside_quote(p_quote uuid,p_customer uuid,p_version integer,p_decision text,p_currency text,p_total bigint,p_event uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE q roadside_quotes%ROWTYPE; a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; aid uuid; rid uuid; total numeric; d roadside_quote_decisions%ROWTYPE;
BEGIN
 SELECT s.assignment_id,x.request_id INTO aid,rid FROM roadside_quotes quoted JOIN roadside_assessments s ON s.id=quoted.assessment_id JOIN roadside_assignments x ON x.id=s.assignment_id WHERE quoted.id=p_quote;
 IF NOT FOUND THEN RAISE EXCEPTION 'quote missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid AND customer_id=p_customer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'quote missing' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM accounts WHERE id=p_customer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM roadside_assignments WHERE id=aid FOR UPDATE;
 SELECT * INTO q FROM roadside_quotes WHERE id=p_quote FOR UPDATE;
 SELECT * INTO d FROM roadside_quote_decisions WHERE quote_id=p_quote;
 IF FOUND THEN
 IF (d.decision,d.currency,d.total_minor) IS DISTINCT FROM (p_decision,p_currency,p_total) THEN RAISE EXCEPTION 'decision conflict' USING ERRCODE='40001'; END IF;
 RETURN d.decision;
 END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('approved','declined') OR r.state<>'arrived' OR a.ended_at IS NOT NULL OR a.accepted_at IS NULL OR r.version IS DISTINCT FROM p_version OR q.state<>'offered' OR q.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'quote conflict' USING ERRCODE='40001'; END IF;
 SELECT sum(quantity::numeric*unit_minor) INTO total FROM roadside_quote_lines WHERE quote_id=p_quote;
 IF total IS NULL OR total IS DISTINCT FROM p_total::numeric OR q.currency IS DISTINCT FROM p_currency THEN RAISE EXCEPTION 'price conflict' USING ERRCODE='40001'; END IF;
 IF p_decision='approved' THEN
 IF NOT EXISTS(SELECT 1 FROM roadside_assessments s WHERE s.id=q.assessment_id AND s.assignment_id=aid AND s.safety_state='safe_to_service' AND NOT EXISTS(SELECT 1 FROM roadside_assessments newer WHERE newer.assignment_id=aid AND (newer.created_at,newer.id)>(s.created_at,s.id))) THEN RAISE EXCEPTION 'assessment stale' USING ERRCODE='40001'; END IF;
 IF EXISTS(SELECT 1 FROM roadside_quotes other JOIN roadside_assessments s ON s.id=other.assessment_id WHERE s.assignment_id=aid AND other.state='approved') THEN RAISE EXCEPTION 'already approved' USING ERRCODE='40001'; END IF;
 END IF;
 INSERT INTO roadside_quote_decisions(quote_id,customer_id,decision,currency,total_minor) VALUES(p_quote,p_customer,p_decision,p_currency,p_total);
 UPDATE roadside_quotes SET state=p_decision WHERE id=p_quote;
 UPDATE roadside_requests SET version=version+1 WHERE id=rid;
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_event,rid,'roadside.quote_'||p_decision,jsonb_build_object('quoteId',p_quote));
 RETURN p_decision;
END $$;
REVOKE EXECUTE ON FUNCTION decide_roadside_quote(uuid,uuid,integer,text,text,bigint,uuid) FROM PUBLIC;
COMMIT;
