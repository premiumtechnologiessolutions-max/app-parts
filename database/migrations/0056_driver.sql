BEGIN;
-- Immutable order snapshot. Never infer which vehicle was chosen by sorting garage entries.
ALTER TABLE cod_orders ADD COLUMN selected_vehicle uuid;
CREATE FUNCTION place_cod_order(p_buyer uuid,p_request uuid,p_offer uuid,p_qty bigint,p_version integer,p_order uuid,p_reservation uuid,p_event uuid,p_name text,p_phone text,p_governorate text,p_address text,p_note text,p_variant uuid,p_vehicle uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE ord uuid; part uuid; motor text;
BEGIN
 ord:=place_cod_order(p_buyer,p_request,p_offer,p_qty,p_version,p_order,p_reservation,p_event,p_name,p_phone,p_governorate,p_address,p_note);
 IF ord<>p_order THEN RETURN ord; END IF;
 IF p_vehicle IS NOT NULL THEN
  SELECT engine_said INTO motor FROM vehicles WHERE id=p_vehicle AND owner_id=p_buyer AND archived_at IS NULL AND variant_id=p_variant FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'choose car again' USING ERRCODE='P0962'; END IF;
 END IF;
 IF p_variant IS NOT NULL THEN
  SELECT part_id INTO STRICT part FROM supplier_offers WHERE id=p_offer;
  PERFORM pg_advisory_xact_lock(hashtextextended('fitment:'||part,0));
  IF EXISTS(SELECT 1 FROM fitment_evidence WHERE part_id=part AND variant_id=p_variant AND active AND reviewed AND status='incompatible') THEN
   RAISE EXCEPTION 'fitment changed' USING ERRCODE='P0961';
  END IF;
  UPDATE cod_orders SET variant_id=p_variant,selected_vehicle=p_vehicle,engine_said=motor WHERE order_id=ord;
 END IF;
 RETURN ord;
END $$;
REVOKE EXECUTE ON FUNCTION place_cod_order(uuid,uuid,uuid,bigint,integer,uuid,uuid,uuid,text,text,text,text,text,uuid,uuid) FROM PUBLIC;
CREATE TABLE insurer_scores(
 account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 market text NOT NULL, insurer text NOT NULL, stars smallint NOT NULL CHECK(stars BETWEEN 1 AND 5),
 updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(account_id,market,insurer)
);
CREATE INDEX insurer_market ON insurer_scores(market,insurer);
COMMIT;
