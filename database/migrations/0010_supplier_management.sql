BEGIN;
CREATE FUNCTION create_supplier_offer(p_id uuid,p_actor uuid,p_org uuid,p_part uuid,p_condition text,p_currency text,p_price bigint,p_stock bigint) RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM memberships m JOIN accounts a ON a.id=m.account_id JOIN organizations o ON o.id=m.organization_id WHERE m.account_id=p_actor AND m.organization_id=p_org AND m.role='supplier' AND a.status='active' AND o.status='active') THEN
 RAISE EXCEPTION 'supplier access denied' USING ERRCODE='42501';
 END IF;
 INSERT INTO inventory(offer_id,on_hand,reserved) VALUES(p_id,p_stock,0);
 INSERT INTO supplier_offers(id,organization_id,part_id,condition,currency,unit_minor,status) VALUES(p_id,p_org,p_part,p_condition,p_currency,p_price,'draft');
 RETURN p_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION create_supplier_offer(uuid,uuid,uuid,uuid,text,text,bigint,bigint) FROM PUBLIC;
COMMIT;
