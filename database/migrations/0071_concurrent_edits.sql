BEGIN;
-- At READ COMMITTED the second query sees the first writer's commit after the
-- account lock. NO KEY UPDATE is compatible with the foreign key checks.
CREATE FUNCTION garage_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.archived_at IS NOT NULL OR
    (TG_OP='UPDATE' AND OLD.archived_at IS NULL AND NEW.owner_id=OLD.owner_id) THEN RETURN NEW; END IF;
 PERFORM 1 FROM accounts WHERE id=NEW.owner_id FOR NO KEY UPDATE;
 IF (SELECT count(*) FROM vehicles WHERE owner_id=NEW.owner_id AND archived_at IS NULL)>=20 THEN RETURN NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER garage_capacity BEFORE INSERT OR UPDATE OF archived_at,owner_id ON vehicles
 FOR EACH ROW EXECUTE FUNCTION garage_capacity();

CREATE FUNCTION contacts_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.owner_id=OLD.owner_id THEN RETURN NEW; END IF;
 PERFORM 1 FROM accounts WHERE id=NEW.owner_id FOR NO KEY UPDATE;
 -- An existing phone may still be renamed via INSERT ON CONFLICT.
 IF NOT EXISTS(SELECT 1 FROM my_contacts WHERE owner_id=NEW.owner_id AND phone=NEW.phone)
    AND (SELECT count(*) FROM my_contacts WHERE owner_id=NEW.owner_id)>=20 THEN RETURN NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contacts_capacity BEFORE INSERT OR UPDATE OF owner_id ON my_contacts
 FOR EACH ROW EXECUTE FUNCTION contacts_capacity();

-- Publishing a second condition may add claims. Only an edit based on the
-- current set may remove them. The lock is shared with publish_supplier_offer.
CREATE OR REPLACE FUNCTION state_supplier_fitment(p_actor uuid,p_org uuid,p_part uuid,p_variants uuid[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF NOT acts_for_supplier(p_actor,p_org) THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('offer:'||p_org||p_part,0));
 INSERT INTO supplier_fitment(organization_id,part_id,variant_id,actor_id)
 SELECT p_org,p_part,x,p_actor FROM unnest(p_variants) x ON CONFLICT DO NOTHING;
 IF (SELECT count(*) FROM supplier_fitment WHERE organization_id=p_org AND part_id=p_part)>300 THEN
  RAISE EXCEPTION 'too many variants' USING ERRCODE='22023';
 END IF;
END $$;

-- Fitment is shared by supplier and part, unlike an individual offer price.
-- The snapshot is the original set of variant ids, with no hash collisions
-- or extra counter to maintain when a claim is removed.
CREATE FUNCTION save_supplier_offer(p_actor uuid,p_offer uuid,p_version integer,p_price bigint,p_stock bigint,p_seen bigint,p_variants uuid[],p_original uuid[]) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE v supplier_offers%ROWTYPE; i inventory%ROWTYPE; saved integer; current_fits uuid[];
BEGIN
 IF p_price IS NULL OR p_price<1 OR p_stock IS NULL OR p_stock<0 OR p_variants IS NULL THEN RAISE EXCEPTION 'invalid offer' USING ERRCODE='22023'; END IF;
 SELECT * INTO i FROM inventory WHERE offer_id=p_offer FOR UPDATE;
 SELECT * INTO v FROM supplier_offers WHERE id=p_offer FOR NO KEY UPDATE;
 IF NOT FOUND OR NOT acts_for_supplier(p_actor,v.organization_id) THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF v.version IS DISTINCT FROM p_version OR i.on_hand IS DISTINCT FROM p_seen OR v.status='withdrawn' THEN RAISE EXCEPTION 'offer changed' USING ERRCODE='40001'; END IF;
 IF p_stock<i.reserved THEN RAISE EXCEPTION 'stock is reserved' USING ERRCODE='AP003'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('offer:'||v.organization_id||v.part_id,0));
 current_fits:=ARRAY(SELECT variant_id FROM supplier_fitment WHERE organization_id=v.organization_id AND part_id=v.part_id ORDER BY variant_id);
 IF current_fits<>ARRAY(SELECT DISTINCT x FROM unnest(coalesce(p_original,p_variants)) x ORDER BY x) THEN
  RAISE EXCEPTION 'fitment changed' USING ERRCODE='40001';
 END IF;
 saved:=v.version;
 IF p_price<>v.unit_minor OR p_stock<>i.on_hand THEN saved:=revise_supplier_offer(p_actor,v.organization_id,p_offer,p_version,p_price,p_stock); END IF;
 DELETE FROM supplier_fitment WHERE organization_id=v.organization_id AND part_id=v.part_id AND NOT variant_id=ANY(p_variants);
 PERFORM state_supplier_fitment(p_actor,v.organization_id,v.part_id,p_variants);
 RETURN saved;
END $$;
-- Old clients may still save prices and stock with unchanged fitment.
CREATE OR REPLACE FUNCTION save_supplier_offer(p_actor uuid,p_offer uuid,p_version integer,p_price bigint,p_stock bigint,p_seen bigint,p_variants uuid[]) RETURNS integer LANGUAGE sql AS $$
 SELECT save_supplier_offer(p_actor,p_offer,p_version,p_price,p_stock,p_seen,p_variants,NULL);
$$;
REVOKE EXECUTE ON FUNCTION garage_capacity(),contacts_capacity(),save_supplier_offer(uuid,uuid,integer,bigint,bigint,bigint,uuid[],uuid[]) FROM PUBLIC;
COMMIT;
