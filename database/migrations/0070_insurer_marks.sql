BEGIN;
-- Keep media out of directory responses and audit payloads.
CREATE TABLE insurer_marks(
 provider_id uuid PRIMARY KEY REFERENCES insurance_providers(id),
 credit text NOT NULL CHECK(length(trim(credit)) BETWEEN 2 AND 120),
 photo text NOT NULL CHECK(length(photo)<=240000 AND photo LIKE 'data:image/jpeg;base64,%')
);
CREATE FUNCTION owner_company(actor uuid,target uuid,seen integer,entry jsonb)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); updated integer;
BEGIN
 updated:=owner_insurer(actor,target,seen,entry-'photo'-'credit');
 IF entry ? 'photo' THEN
  IF entry->>'photo'='remove' THEN
   DELETE FROM insurer_marks WHERE provider_id=target;
  ELSE
   INSERT INTO insurer_marks(provider_id,credit,photo) VALUES(target,entry->>'credit',entry->>'photo')
   ON CONFLICT(provider_id) DO UPDATE SET credit=excluded.credit,photo=excluded.photo;
  END IF;
  PERFORM log_admin(actor,who,'owner_mark',target,jsonb_build_object('name',entry->>'name',
   'removed',entry->>'photo'='remove','credit',entry->>'credit','revision',updated));
 END IF;
 RETURN updated;
END $$;
REVOKE EXECUTE ON FUNCTION owner_company(uuid,uuid,integer,jsonb) FROM PUBLIC;
COMMIT;
