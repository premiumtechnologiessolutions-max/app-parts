BEGIN;
CREATE TABLE inventory (
 offer_id uuid PRIMARY KEY,
 on_hand bigint NOT NULL CHECK (on_hand >= 0),
 reserved bigint NOT NULL DEFAULT 0 CHECK (reserved >= 0),
 CHECK (reserved <= on_hand)
);
CREATE TABLE inventory_reservations (
 id uuid PRIMARY KEY,
 offer_id uuid NOT NULL REFERENCES inventory(offer_id),
 buyer_id uuid NOT NULL,
 quantity bigint NOT NULL CHECK (quantity > 0),
 expires_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'active' CHECK (state IN ('active','released','consumed')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reservation_expiry ON inventory_reservations(expires_at) WHERE state='active';
-- Caller must authorize buyer and offer, and execute in a transaction.
CREATE FUNCTION reserve_inventory(p_id uuid,p_offer uuid,p_buyer uuid,p_qty bigint,p_expiry timestamptz)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF p_qty IS NULL OR p_qty <= 0 OR p_expiry IS NULL OR p_expiry <= now() THEN RAISE EXCEPTION 'invalid reservation'; END IF;
 UPDATE inventory SET reserved=reserved+p_qty WHERE offer_id=p_offer AND on_hand-reserved>=p_qty;
 IF NOT FOUND THEN RAISE EXCEPTION 'insufficient inventory'; END IF;
 INSERT INTO inventory_reservations(id,offer_id,buyer_id,quantity,expires_at) VALUES(p_id,p_offer,p_buyer,p_qty,p_expiry);
END; $$;
CREATE FUNCTION settle_reservation(p_id uuid,p_consume boolean)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE r inventory_reservations%ROWTYPE;
BEGIN
 IF p_consume IS NULL THEN RAISE EXCEPTION 'invalid settlement'; END IF;
 SELECT * INTO r FROM inventory_reservations WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR r.state <> 'active' THEN RAISE EXCEPTION 'inactive reservation'; END IF;
 IF p_consume AND r.expires_at <= now() THEN RAISE EXCEPTION 'expired reservation'; END IF;
 UPDATE inventory SET reserved=reserved-r.quantity,on_hand=on_hand-CASE WHEN p_consume THEN r.quantity ELSE 0 END WHERE offer_id=r.offer_id;
 UPDATE inventory_reservations SET state=CASE WHEN p_consume THEN 'consumed' ELSE 'released' END WHERE id=p_id;
END; $$;
COMMIT;
