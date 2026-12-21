BEGIN;
CREATE INDEX vehicle_variant_search ON vehicle_variants(lower(make),lower(model),model_year,id);
COMMIT;
