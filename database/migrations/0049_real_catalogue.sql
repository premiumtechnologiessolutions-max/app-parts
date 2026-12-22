BEGIN;
-- Real cars come from packages/catalog. An empty engine_code means nobody has sourced one: the driver says it.
ALTER TABLE vehicle_variants DROP CONSTRAINT vehicle_variants_body_check;
ALTER TABLE vehicle_variants ADD CONSTRAINT vehicle_variants_body_check CHECK(body IN ('sedan','hatch','suv','pickup','van'));
ALTER TABLE vehicle_variants
 ADD COLUMN source text,
 -- Off when a car leaves the catalogue. Garages and orders that already point at it keep working.
 ADD COLUMN listed boolean NOT NULL DEFAULT true;
CREATE INDEX vehicle_variants_listed ON vehicle_variants(make,model,model_year DESC) WHERE listed AND body IS NOT NULL;
-- What the driver read off the registration card. It travels with the order and never counts as evidence of fit.
ALTER TABLE vehicles ADD COLUMN engine_said text CHECK(engine_said ~ '^([0-9]\.[0-9]|electric)$');
ALTER TABLE cod_orders ADD COLUMN engine_said text CHECK(engine_said ~ '^([0-9]\.[0-9]|electric)$');

CREATE OR REPLACE FUNCTION place_cod_order(p_buyer uuid,p_request uuid,p_offer uuid,p_qty bigint,p_version integer,p_order uuid,p_reservation uuid,p_event uuid,p_name text,p_phone text,p_governorate text,p_address text,p_note text,p_variant uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE ord uuid;
BEGIN
 ord:=place_cod_order(p_buyer,p_request,p_offer,p_qty,p_version,p_order,p_reservation,p_event,p_name,p_phone,p_governorate,p_address,p_note);
 UPDATE cod_orders SET variant_id=p_variant,
  engine_said=(SELECT engine_said FROM vehicles WHERE owner_id=p_buyer AND variant_id=p_variant AND archived_at IS NULL ORDER BY created_at DESC,id DESC LIMIT 1)
  WHERE order_id=ord AND ord=p_order AND p_variant IS NOT NULL;
 RETURN ord;
END $$;

-- Used parts often carry no number. Such a part is one shop's own piece: it is never merged with another,
-- never sold as new, and part_number then holds an internal key that no screen shows.
ALTER TABLE parts ADD COLUMN numbered boolean NOT NULL DEFAULT true;

-- As before, and p_number may now be NULL for a used part.
CREATE OR REPLACE FUNCTION publish_supplier_offer(p_id uuid,p_actor uuid,p_org uuid,p_part uuid,p_kind text,p_maker text,p_number text,p_description text,p_condition text,p_price bigint,p_stock bigint,p_variants uuid[]) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE part uuid:=p_part; maker uuid; twin uuid; plain text:=regexp_replace(upper(p_number),'[^A-Z0-9]','','g');
BEGIN
 IF NOT acts_for_supplier(p_actor,p_org) THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 IF p_price IS NULL OR p_price<1 OR p_stock IS NULL OR p_stock<0 OR p_variants IS NULL THEN RAISE EXCEPTION 'invalid offer' USING ERRCODE='22023'; END IF;
 IF part IS NULL THEN
  IF p_kind IS NULL OR plain='' OR (plain IS NULL AND p_condition IS DISTINCT FROM 'used') THEN RAISE EXCEPTION 'invalid part' USING ERRCODE='22023'; END IF;
  -- One at a time, so two suppliers adding the same part end up sharing it.
  PERFORM pg_advisory_xact_lock(hashtextextended('catalogue-add',0));
  SELECT id INTO maker FROM manufacturers WHERE lower(name)=lower(p_maker) ORDER BY id LIMIT 1;
  IF maker IS NULL THEN INSERT INTO manufacturers(id,name) VALUES(gen_random_uuid(),p_maker) RETURNING id INTO maker; END IF;
  IF plain IS NULL THEN
   -- The same words from the same shop are the same piece, so a repeated press finds the first one.
   SELECT p.id INTO part FROM parts p JOIN supplier_offers o ON o.part_id=p.id AND o.organization_id=p_org AND o.status<>'withdrawn'
    WHERE p.manufacturer_id=maker AND NOT p.numbered AND p.kind=p_kind AND p.description=p_description ORDER BY p.id LIMIT 1;
  ELSE
   SELECT id INTO part FROM parts WHERE manufacturer_id=maker AND numbered AND regexp_replace(upper(part_number),'[^A-Z0-9]','','g')=plain ORDER BY id LIMIT 1;
  END IF;
  IF part IS NULL THEN
   INSERT INTO parts(id,manufacturer_id,part_number,description,kind,added_by,numbered) VALUES(gen_random_uuid(),maker,coalesce(p_number,'~'||gen_random_uuid()),p_description,p_kind,p_org,p_number IS NOT NULL) RETURNING id INTO part;
  END IF;
  UPDATE parts SET kind=p_kind WHERE id=part AND kind IS NULL;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('offer:'||p_org||part,0));
 SELECT id INTO twin FROM supplier_offers WHERE organization_id=p_org AND part_id=part AND condition=p_condition AND status<>'withdrawn' LIMIT 1;
 IF twin IS NOT NULL THEN RAISE EXCEPTION 'already listed' USING ERRCODE='AP002',DETAIL=twin::text; END IF;
 -- Someone else's unnumbered piece cannot be stocked by a second shop, nor offered as new.
 IF p_part IS NOT NULL AND EXISTS(SELECT 1 FROM parts WHERE id=part AND NOT numbered AND (added_by IS DISTINCT FROM p_org OR p_condition<>'used')) THEN RAISE EXCEPTION 'invalid part' USING ERRCODE='22023'; END IF;
 PERFORM create_supplier_offer(p_id,p_actor,p_org,part,p_condition,'USD',p_price,p_stock);
 PERFORM change_offer_status(p_actor,p_org,p_id,0,'active');
 PERFORM state_supplier_fitment(p_actor,p_org,part,p_variants);
 RETURN p_id;
END $$;
COMMIT;
