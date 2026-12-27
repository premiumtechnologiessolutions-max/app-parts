BEGIN;
-- Only an explicit save from a delivered order links an installation. Old entries remain independent.
ALTER TABLE maintenance_records ADD COLUMN source_order uuid REFERENCES cod_orders(order_id);
CREATE UNIQUE INDEX one_installation_per_order ON maintenance_records(source_order) WHERE source_order IS NOT NULL;

CREATE FUNCTION add_order_installation(
 p_owner uuid,p_vehicle uuid,p_topic text,p_label text,p_note text,p_on date,
 p_km integer,p_cost integer,p_every_km integer,p_every_months integer,p_order uuid
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE made uuid;
BEGIN
 -- The same vehicle lock serializes saves and corrections with the rest of the car book.
 PERFORM own_car(p_owner,p_vehicle);
 IF NOT EXISTS(
   SELECT 1 FROM orders o JOIN cod_orders c ON c.order_id=o.id
   JOIN vehicles v ON v.id=c.selected_vehicle AND v.variant_id=c.variant_id
   WHERE o.id=p_order AND o.state='delivered' AND o.buyer_id=p_owner AND v.id=p_vehicle
 ) THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF EXISTS(SELECT 1 FROM maintenance_records WHERE source_order=p_order) THEN
   RAISE EXCEPTION 'installation already recorded' USING ERRCODE='AP010';
 END IF;
 made:=add_car_entry(p_owner,p_vehicle,p_topic,p_label,p_note,p_on,p_km,p_cost,p_every_km,p_every_months);
 UPDATE maintenance_records SET source_order=p_order WHERE id=made;
 RETURN made;
END $$;
COMMIT;
