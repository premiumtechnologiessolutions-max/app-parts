BEGIN;
-- Only the catalogue curator can import a release. No rights to publish evidence through the web login.
CREATE TABLE catalogue_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 publisher text NOT NULL CHECK(length(trim(publisher)) BETWEEN 2 AND 120),
 revision text NOT NULL CHECK(length(trim(revision)) BETWEEN 1 AND 80),
 source_url text NOT NULL CHECK(source_url ~ '^https://[^[:space:]]+$'),
 reviewed_by uuid NOT NULL REFERENCES accounts(id),
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 review_due timestamptz NOT NULL CHECK(review_due>reviewed_at),
 withdrawn_at timestamptz,
 UNIQUE(publisher,revision)
);
CREATE TABLE documented_fitment (
 evidence_id uuid PRIMARY KEY REFERENCES fitment_evidence(id),
 source_id uuid NOT NULL REFERENCES catalogue_sources(id),
 source_locator text NOT NULL CHECK(length(trim(source_locator)) BETWEEN 1 AND 200)
);
CREATE TABLE part_references (
 part_id uuid NOT NULL REFERENCES parts(id),
 source_id uuid NOT NULL REFERENCES catalogue_sources(id),
 reference text NOT NULL CHECK(length(trim(reference)) BETWEEN 2 AND 80),
 kind text NOT NULL CHECK(kind IN ('oem','manufacturer')),
 PRIMARY KEY(part_id,source_id,reference)
);
CREATE INDEX part_reference_lookup ON part_references(lower(reference));
-- A catalogue row can have more than one documented trim. No automatic selection by model name.
CREATE TABLE variant_specs (
 variant_id uuid NOT NULL REFERENCES vehicle_variants(id),
 source_id uuid NOT NULL REFERENCES catalogue_sources(id),
 generation text NOT NULL CHECK(length(trim(generation))>0),
 trim_name text NOT NULL CHECK(length(trim(trim_name))>0),
 engine_code text NOT NULL CHECK(length(trim(engine_code))>0),
 transmission text, fuel text, displacement_cc integer CHECK(displacement_cc>0), region text,
 local_availability text NOT NULL CHECK(local_availability IN ('documented','unknown')),
 PRIMARY KEY(variant_id,source_id,generation,trim_name,engine_code)
);
CREATE VIEW current_catalogue_sources WITH (security_invoker=true) AS
 SELECT id,publisher,revision,reviewed_at FROM catalogue_sources
 WHERE withdrawn_at IS NULL AND reviewed_at<=now() AND review_due>now();
COMMIT;
