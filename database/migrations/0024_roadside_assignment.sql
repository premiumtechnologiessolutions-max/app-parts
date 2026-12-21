BEGIN;
CREATE TABLE roadside_assignment_events(
 request_id uuid NOT NULL REFERENCES roadside_requests(id),
 version integer NOT NULL, actor_id uuid NOT NULL REFERENCES accounts(id),
 assignment_id uuid NOT NULL REFERENCES roadside_assignments(id),
 event_type text NOT NULL CHECK(event_type IN ('assigned','released')),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(request_id,version)
);
CREATE FUNCTION assign_roadside(p_request uuid,p_org uuid,p_tech uuid,p_actor uuid,p_version integer,p_assignment uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE r roadside_requests%ROWTYPE; p roadside_provider_profiles%ROWTYPE; h double precision;
BEGIN
 SELECT * INTO r FROM roadside_requests WHERE id=p_request FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'request missing' USING ERRCODE='P0002'; END IF;
 IF r.state<>'requested' OR r.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'request conflict' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM organizations WHERE id=p_org AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'organization unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM memberships m JOIN accounts a ON a.id=m.account_id WHERE m.organization_id=p_org AND m.account_id=p_actor AND m.role='dispatcher' AND a.status='active' FOR SHARE OF m,a;
 IF NOT FOUND THEN RAISE EXCEPTION 'dispatcher unauthorized' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM memberships m JOIN accounts a ON a.id=m.account_id WHERE m.organization_id=p_org AND m.account_id=p_tech AND m.role=CASE WHEN r.category='tow' THEN 'tow' ELSE 'mechanic' END AND a.status='active' FOR SHARE OF m,a;
 IF NOT FOUND THEN RAISE EXCEPTION 'technician unauthorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO p FROM roadside_provider_profiles WHERE organization_id=p_org FOR SHARE;
 IF NOT FOUND OR p.verification_state<>'verified' OR NOT p.accepting_requests THEN RAISE EXCEPTION 'provider unavailable' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM roadside_provider_capabilities WHERE organization_id=p_org AND category=r.category FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unsupported category' USING ERRCODE='40001'; END IF;
 h:=power(sin(radians((r.latitude-p.coverage_latitude)::double precision)/2),2)+cos(radians(r.latitude::double precision))*cos(radians(p.coverage_latitude::double precision))*power(sin(radians((r.longitude-p.coverage_longitude)::double precision)/2),2);
 IF 6371*2*asin(sqrt(least(1.0,greatest(0.0,h))))>p.radius_km THEN RAISE EXCEPTION 'outside coverage' USING ERRCODE='40001'; END IF;
 INSERT INTO roadside_assignments(id,request_id,organization_id,technician_id) VALUES(p_assignment,p_request,p_org,p_tech);
 UPDATE roadside_requests SET state='assigned',version=version+1 WHERE id=p_request;
 INSERT INTO roadside_assignment_events(request_id,version,actor_id,assignment_id,event_type) VALUES(p_request,r.version+1,p_actor,p_assignment,'assigned');
 RETURN p_assignment;
END $$;
REVOKE EXECUTE ON FUNCTION assign_roadside(uuid,uuid,uuid,uuid,integer,uuid) FROM PUBLIC;
COMMIT;
