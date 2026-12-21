BEGIN;
CREATE TABLE offer_status_events(
 offer_id uuid NOT NULL REFERENCES supplier_offers(id),
 version integer NOT NULL,
 actor_id uuid NOT NULL REFERENCES accounts(id),
 previous_status text NOT NULL,
 next_status text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(offer_id,version)
);
CREATE FUNCTION change_offer_status(p_actor uuid,p_org uuid,p_offer uuid,p_version integer,p_next text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v supplier_offers%ROWTYPE;
BEGIN
 PERFORM 1 FROM memberships m JOIN accounts a ON a.id=m.account_id JOIN organizations o ON o.id=m.organization_id WHERE m.account_id=p_actor AND m.organization_id=p_org AND m.role='supplier' AND a.status='active' AND o.status='active' FOR SHARE OF m,a,o;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer AND organization_id=p_org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF p_version IS NULL OR v.version<>p_version OR p_next IS NULL OR NOT ((v.status='draft' AND p_next IN ('active','withdrawn')) OR (v.status='active' AND p_next='withdrawn')) THEN RAISE EXCEPTION 'status conflict' USING ERRCODE='40001'; END IF;
 UPDATE supplier_offers SET status=p_next,version=version+1,updated_at=now() WHERE id=p_offer;
 INSERT INTO offer_status_events(offer_id,version,actor_id,previous_status,next_status) VALUES(p_offer,v.version+1,p_actor,v.status,p_next);
 RETURN v.version+1;
END;
$$;
REVOKE EXECUTE ON FUNCTION change_offer_status(uuid,uuid,uuid,integer,text) FROM PUBLIC;
COMMIT;
