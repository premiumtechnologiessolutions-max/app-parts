BEGIN;
-- Keep licensed batches read-only. Independently reviewed numbers have their own withdrawal lifetime.
CREATE TABLE reviewed_numbers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), part_id uuid NOT NULL REFERENCES parts(id),
 kind text NOT NULL CHECK(kind IN ('oem','manufacturer')),
 reference text NOT NULL CHECK(length(trim(reference)) BETWEEN 2 AND 80),
 publisher text NOT NULL CHECK(length(trim(publisher)) BETWEEN 2 AND 120),
 edition text NOT NULL CHECK(length(trim(edition)) BETWEEN 1 AND 80),
 source_url text NOT NULL CHECK(source_url ~ '^https://[^[:space:]]+$'),
 reviewed_at timestamptz NOT NULL DEFAULT now(), reviewed_by uuid NOT NULL REFERENCES admins(account_id),
 valid_through date NOT NULL, withdrawn_at timestamptz
);
CREATE UNIQUE INDEX one_number ON reviewed_numbers(part_id,kind,reference,publisher,edition) WHERE withdrawn_at IS NULL;
CREATE INDEX reviewed_number_search ON reviewed_numbers(catalogue_number(reference)) WHERE withdrawn_at IS NULL;
CREATE VIEW current_numbers WITH (security_invoker=true) AS
 SELECT r.part_id,r.kind,r.reference,z.publisher,z.revision,z.reviewed_at,z.id
 FROM part_references r JOIN current_catalogue_sources z ON z.id=r.source_id
 UNION ALL
 SELECT part_id,kind,reference,publisher,edition,reviewed_at,id FROM reviewed_numbers
 WHERE withdrawn_at IS NULL AND valid_through >= (now() AT TIME ZONE 'Asia/Beirut')::date;

CREATE FUNCTION owner_number(actor uuid, part uuid, entry jsonb) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); target uuid;
BEGIN
 IF entry ? 'withdraw' THEN
  UPDATE reviewed_numbers SET withdrawn_at=now() WHERE id=(entry->>'withdraw')::uuid AND part_id=part AND withdrawn_at IS NULL RETURNING id INTO STRICT target;
 ELSE
  IF (entry->>'until')::date < (now() AT TIME ZONE 'Asia/Beirut')::date THEN RAISE EXCEPTION 'expired' USING ERRCODE='22023'; END IF;
  INSERT INTO reviewed_numbers(part_id,kind,reference,publisher,edition,source_url,reviewed_by,valid_through)
   SELECT part,entry->>'kind',entry->>'reference',entry->>'publisher',entry->>'edition',entry->>'source',actor,(entry->>'until')::date FROM parts WHERE id=part AND hidden_at IS NULL
   RETURNING id INTO STRICT target;
 END IF;
 PERFORM log_admin(actor,who,'owner_number',part,jsonb_build_object('record',target,'withdrawn',entry ? 'withdraw'));
 RETURN target;
END $$;
REVOKE EXECUTE ON FUNCTION owner_number(uuid,uuid,jsonb) FROM PUBLIC;
COMMIT;
