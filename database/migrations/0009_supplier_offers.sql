BEGIN;
CREATE TABLE supplier_offers(
 id uuid PRIMARY KEY REFERENCES inventory(offer_id),
 organization_id uuid NOT NULL REFERENCES organizations(id),
 part_id uuid NOT NULL REFERENCES parts(id),
 condition text NOT NULL CHECK(condition IN ('new','used','remanufactured')),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 unit_minor bigint NOT NULL CHECK(unit_minor>=0),
 status text NOT NULL CHECK(status IN ('draft','active','withdrawn')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX supplier_offer_lookup ON supplier_offers(part_id,currency,unit_minor,id) WHERE status='active';
COMMIT;
