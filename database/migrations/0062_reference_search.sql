BEGIN;
-- A compact identifier is only used to find candidates. Keep leading zeros and the public spelling.
-- Limit folding to familiar separators, so a non-Latin name never collapses to its digits.
CREATE FUNCTION catalogue_number(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT CASE WHEN value COLLATE "C" ~ '[0-9٠-٩۰-۹]' AND value COLLATE "C" ~ '^[a-zA-Z0-9٠-٩۰-۹ ./_-]+$'
   THEN NULLIF(translate(upper(value COLLATE "C"),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹ ./_-','01234567890123456789'),'') END
$$;
CREATE INDEX parts_compact_number ON parts(catalogue_number(part_number)) WHERE numbered;
CREATE INDEX part_references_compact ON part_references(catalogue_number(reference));
CREATE INDEX part_references_pieces ON part_references USING gin(lower(reference) gin_trgm_ops);
COMMIT;
