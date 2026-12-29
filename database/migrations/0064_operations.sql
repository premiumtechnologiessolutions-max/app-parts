BEGIN;
-- A grant is bound to one administrator term. The web login cannot grant itself ownership.
CREATE TABLE owner_permits(
 account_id uuid PRIMARY KEY REFERENCES admins(account_id),
 term timestamptz NOT NULL
);
CREATE FUNCTION owner_name(actor uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(actor);
BEGIN
 PERFORM pg_advisory_xact_lock_shared(hashtextextended(actor::text,961));
 IF (SELECT code FROM installation_market) IS DISTINCT FROM 'LB' OR NOT EXISTS(
  SELECT 1 FROM owner_permits p JOIN admins a ON a.account_id=p.account_id AND a.granted_at=p.term
  WHERE p.account_id=actor) THEN RAISE EXCEPTION 'not found' USING ERRCODE='42501'; END IF;
 RETURN who;
END $$;
CREATE FUNCTION owner_permit(actor uuid, enabled boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(actor);
BEGIN
 IF (SELECT code FROM installation_market) IS DISTINCT FROM 'LB' THEN RAISE EXCEPTION 'not found' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,961));
 IF enabled THEN
  INSERT INTO owner_permits SELECT account_id,granted_at FROM admins WHERE account_id=actor
  ON CONFLICT(account_id) DO UPDATE SET term=excluded.term;
 ELSE DELETE FROM owner_permits WHERE account_id=actor;
 END IF;
 PERFORM log_admin(actor,who,'owner_access',actor,jsonb_build_object('enabled',enabled));
END $$;

ALTER TABLE vehicle_variants ADD COLUMN profile jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(profile)='object'),
 ADD COLUMN managed boolean NOT NULL DEFAULT false,
 ADD COLUMN revision integer NOT NULL DEFAULT 0;
-- Different types or trims may use the same engine. Keep the UUID as the application key.
ALTER TABLE vehicle_variants DROP CONSTRAINT vehicle_variants_make_model_model_year_engine_code_market_key;
CREATE UNIQUE INDEX variant_identity ON vehicle_variants(make,model,model_year,engine_code,market,
 (coalesce(profile->>'generation','')),(coalesce(profile->>'chassis','')),(coalesce(profile->>'trim','')));
CREATE TABLE vehicle_photos (
 variant_id uuid PRIMARY KEY REFERENCES vehicle_variants(id),
 photo text NOT NULL CHECK(length(photo) BETWEEN 32 AND 240000 AND photo LIKE 'data:image/jpeg;base64,%'),
 credit text NOT NULL CHECK(length(trim(credit)) BETWEEN 2 AND 120)
);
CREATE TABLE insurance_terms(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 company text NOT NULL CHECK(length(company) BETWEEN 2 AND 40),
 cover text NOT NULL CHECK(cover IN ('b','m','t','a')),
 ceiling integer NOT NULL CHECK(ceiling>0),
 premium integer NOT NULL CHECK(premium BETWEEN 1 AND 999999),
 source text NOT NULL CHECK(source ~ '^https://[^[:space:]]+$'),
 reviewed date NOT NULL,
 valid_through date NOT NULL CHECK(valid_through>=reviewed),
 active boolean NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 UNIQUE(company,cover,ceiling)
);

CREATE FUNCTION owner_stock(actor uuid, target uuid, seen_version integer, seen_stock bigint, new_price bigint, new_stock bigint, reason text)
 RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); i inventory%ROWTYPE; v supplier_offers%ROWTYPE;
BEGIN
 IF new_price NOT BETWEEN 1 AND 10000000 OR new_stock NOT BETWEEN 0 AND 9999 OR length(trim(reason)) NOT BETWEEN 3 AND 180
 THEN RAISE EXCEPTION 'bad revision' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT i FROM inventory WHERE offer_id=target FOR UPDATE;
 SELECT * INTO STRICT v FROM supplier_offers WHERE id=target FOR NO KEY UPDATE;
 IF v.currency<>'USD' OR v.status='withdrawn' OR v.version IS DISTINCT FROM seen_version OR i.on_hand IS DISTINCT FROM seen_stock OR new_stock<i.reserved
 THEN RAISE EXCEPTION 'conflict' USING ERRCODE='40001'; END IF;
 UPDATE inventory SET on_hand=new_stock WHERE offer_id=target;
 UPDATE supplier_offers SET unit_minor=new_price, version=version+1,updated_at=now() WHERE id=target;
 INSERT INTO offer_revisions(offer_id,version,actor_id,old_price,new_price,old_stock,new_stock)
 VALUES(target,v.version+1,actor,v.unit_minor,new_price,i.on_hand,new_stock);
 PERFORM log_admin(actor,who,'owner_stock',target,jsonb_build_object('oldPrice',v.unit_minor,'price',new_price,'oldStock',i.on_hand,'stock',new_stock,'reason',reason));
 RETURN v.version+1;
END $$;

CREATE FUNCTION owner_vehicle(actor uuid, target uuid, seen integer, entry jsonb)
 RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); rev integer; v vehicle_variants%ROWTYPE;
BEGIN
 IF seen=-1 THEN
  INSERT INTO vehicle_variants(id,make,model,make_ar,model_ar,model_year,engine_code,market,body,source,profile,managed,revision,listed)
  VALUES(target,entry->>'make',entry->>'model',entry->>'makeAr',entry->>'modelAr',(entry->>'year')::int,entry->>'engine','LB',entry->>'body',entry->>'source',entry->'profile',true,1,(entry->>'listed')::boolean)
  RETURNING revision INTO rev;
 ELSE
  SELECT * INTO STRICT v FROM vehicle_variants WHERE id=target AND market='LB' FOR UPDATE;
  -- A change of identity needs a new variant. It must never inherit the old part proofs.
  IF v.revision<>seen OR v.make<>entry->>'make' OR v.model<>entry->>'model' OR v.model_year<>(entry->>'year')::int OR v.engine_code<>entry->>'engine'
     OR (entry->>'source' LIKE 'wikidata:%' AND v.source IS DISTINCT FROM entry->>'source') OR v.body IS DISTINCT FROM entry->>'body' OR coalesce(v.profile->>'chassis','')<>coalesce(entry->'profile'->>'chassis','')
     OR coalesce(v.profile->>'generation','')<>coalesce(entry->'profile'->>'generation','')
     OR coalesce(v.profile->>'trim','')<>coalesce(entry->'profile'->>'trim','')
  THEN RAISE EXCEPTION 'identity or version changed' USING ERRCODE='40001'; END IF;
  UPDATE vehicle_variants SET make_ar=entry->>'makeAr',model_ar=entry->>'modelAr',source=entry->>'source',profile=(profile-'fuel'-'drive'-'cc')||(entry->'profile'),managed=true,revision=revision+1,listed=(entry->>'listed')::boolean
  WHERE id=target RETURNING revision INTO rev;
 END IF;
 IF entry->>'photo'='remove' THEN DELETE FROM vehicle_photos WHERE variant_id=target;
 ELSIF entry->>'photo' IS NOT NULL THEN
   INSERT INTO vehicle_photos(variant_id,photo,credit) VALUES(target,entry->>'photo',entry->>'credit')
   ON CONFLICT(variant_id) DO UPDATE SET photo=excluded.photo,credit=excluded.credit;
 END IF;
 PERFORM log_admin(actor,who,'owner_vehicle',target,jsonb_build_object('name',concat(entry->>'make',' ',entry->>'model',' ',entry->>'year'),'revision',rev,'listed',entry->'listed','photoChanged',entry->>'photo' IS NOT NULL));
 RETURN rev;
END $$;

CREATE FUNCTION owner_tariff(actor uuid, target uuid, seen integer, entry jsonb)
 RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); rev integer; previous insurance_terms%ROWTYPE;
BEGIN
 IF seen=-1 THEN
  INSERT INTO insurance_terms(id,company,cover,ceiling,premium,source,reviewed,valid_through,active)
  VALUES(target,entry->>'company',entry->>'cover',(entry->>'ceiling')::integer,(entry->>'premium')::integer,entry->>'source',(entry->>'reviewed')::date,(entry->>'until')::date,(entry->>'active')::boolean)
  RETURNING revision INTO rev;
 ELSE
  SELECT * INTO STRICT previous FROM insurance_terms WHERE id=target FOR UPDATE;
  IF previous.revision<>seen OR previous.company<>entry->>'company' OR previous.cover<>entry->>'cover' OR previous.ceiling<>(entry->>'ceiling')::int THEN RAISE EXCEPTION 'conflict' USING ERRCODE='40001'; END IF;
  UPDATE insurance_terms SET premium=(entry->>'premium')::int,source=entry->>'source',reviewed=(entry->>'reviewed')::date,
    valid_through=(entry->>'until')::date,active=(entry->>'active')::boolean,revision=revision+1
    WHERE id=target RETURNING revision INTO rev;
 END IF;
 PERFORM log_admin(actor,who,'owner_tariff',target,jsonb_build_object('name',entry->>'company','before',to_jsonb(previous),'after',entry));
 RETURN rev;
END $$;
REVOKE EXECUTE ON FUNCTION owner_permit(uuid,boolean),owner_name(uuid),owner_vehicle(uuid,uuid,integer,jsonb),owner_tariff(uuid,uuid,integer,jsonb),owner_stock(uuid,uuid,integer,bigint,bigint,bigint,text) FROM PUBLIC;
COMMIT;
