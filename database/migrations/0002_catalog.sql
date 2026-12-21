BEGIN;
CREATE TABLE vehicle_variants (
 id uuid PRIMARY KEY, make text NOT NULL, model text NOT NULL,
 model_year integer NOT NULL CHECK(model_year BETWEEN 1886 AND 2200),
 engine_code text NOT NULL, market text NOT NULL,
 UNIQUE(make,model,model_year,engine_code,market)
);
CREATE TABLE manufacturers(id uuid PRIMARY KEY,name text NOT NULL UNIQUE);
CREATE TABLE parts(id uuid PRIMARY KEY,manufacturer_id uuid NOT NULL REFERENCES manufacturers(id),part_number text NOT NULL,description text NOT NULL,UNIQUE(manufacturer_id,part_number));
CREATE TABLE fitment_evidence(
 id uuid PRIMARY KEY,part_id uuid NOT NULL REFERENCES parts(id),
 variant_id uuid NOT NULL REFERENCES vehicle_variants(id),
 source text NOT NULL CHECK(length(trim(source))>0),
 revision text NOT NULL CHECK(length(trim(revision))>0),
 status text NOT NULL CHECK(status IN ('verified','incompatible')),
 active boolean NOT NULL DEFAULT true, reviewed boolean NOT NULL DEFAULT false,
 UNIQUE(part_id,variant_id,source,revision)
);
CREATE INDEX fitment_lookup ON fitment_evidence(part_id,variant_id) WHERE active AND reviewed;
COMMIT;
