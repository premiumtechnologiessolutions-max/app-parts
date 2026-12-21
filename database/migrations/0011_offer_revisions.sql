BEGIN;
ALTER TABLE supplier_offers ADD COLUMN version integer NOT NULL DEFAULT 0 CHECK(version>=0);
CREATE TABLE offer_revisions(
 offer_id uuid NOT NULL REFERENCES supplier_offers(id),
 version integer NOT NULL,
 actor_id uuid NOT NULL REFERENCES accounts(id),
 old_price bigint NOT NULL,new_price bigint NOT NULL,
 old_stock bigint NOT NULL,new_stock bigint NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(offer_id,version)
);
CREATE FUNCTION revise_supplier_offer(p_actor uuid,p_org uuid,p_offer uuid,p_version integer,p_price bigint,p_stock bigint) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v supplier_offers%ROWTYPE; i inventory%ROWTYPE;
BEGIN
 IF p_price IS NULL OR p_stock IS NULL OR p_version IS NULL OR p_price<0 OR p_stock<0 THEN RAISE EXCEPTION 'invalid revision' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM memberships m JOIN accounts a ON a.id=m.account_id JOIN organizations o ON o.id=m.organization_id WHERE m.account_id=p_actor AND m.organization_id=p_org AND m.role='supplier' AND a.status='active' AND o.status='active' FOR SHARE OF m,a,o;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO i FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer AND organization_id=p_org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'offer not found' USING ERRCODE='P0002'; END IF;
 IF v.version<>p_version OR p_stock<i.reserved OR v.status='withdrawn' THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='40001'; END IF;
 UPDATE inventory SET on_hand=p_stock WHERE offer_id=p_offer;
 UPDATE supplier_offers SET unit_minor=p_price,version=version+1,updated_at=now() WHERE id=p_offer;
 INSERT INTO offer_revisions(offer_id,version,actor_id,old_price,new_price,old_stock,new_stock) VALUES(p_offer,v.version+1,p_actor,v.unit_minor,p_price,i.on_hand,p_stock);
 RETURN v.version+1;
END;
$$;
REVOKE EXECUTE ON FUNCTION revise_supplier_offer(uuid,uuid,uuid,integer,bigint,bigint) FROM PUBLIC;
COMMIT;
