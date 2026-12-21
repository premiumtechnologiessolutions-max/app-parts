BEGIN;
CREATE FUNCTION decide_roadside_change(p_change uuid,p_customer uuid,p_version integer,p_decision text,p_currency text,p_total bigint,p_event uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE c roadside_change_orders%ROWTYPE; d roadside_change_decisions%ROWTYPE; a roadside_assignments%ROWTYPE; r roadside_requests%ROWTYPE; aid uuid; rid uuid; total numeric; approved_total numeric;
BEGIN
 SELECT x.assignment_id,a.request_id INTO aid,rid FROM roadside_change_orders x JOIN roadside_assignments a ON a.id=x.assignment_id WHERE x.id=p_change;
 IF NOT FOUND THEN RAISE EXCEPTION 'change missing' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM roadside_requests WHERE id=rid AND customer_id=p_customer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'change missing' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM accounts WHERE id=p_customer AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO a FROM roadside_assignments WHERE id=aid FOR UPDATE;
 SELECT * INTO c FROM roadside_change_orders WHERE id=p_change FOR UPDATE;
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
COMMIT;
