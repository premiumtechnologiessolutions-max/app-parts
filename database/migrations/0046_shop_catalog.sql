BEGIN;
-- Taxonomy keys live in packages/domain/src/taxonomy.mjs; the database only guards their shape.
ALTER TABLE parts ADD COLUMN kind text CHECK(kind ~ '^[a-z_]{2,40}$');
CREATE INDEX parts_kind ON parts(kind,id) WHERE kind IS NOT NULL;
ALTER TABLE vehicle_variants ADD COLUMN body text CHECK(body IN ('sedan','hatch','suv','pickup'));
ALTER TABLE vehicle_variants ADD COLUMN make_ar text, ADD COLUMN model_ar text;
ALTER TABLE vehicles ADD COLUMN archived_at timestamptz;
CREATE INDEX vehicles_active_owner ON vehicles(owner_id,created_at DESC) WHERE archived_at IS NULL;
CREATE INDEX orders_buyer_recent ON orders(buyer_id,created_at DESC,id DESC);
COMMIT;
