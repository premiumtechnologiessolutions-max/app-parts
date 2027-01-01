BEGIN;
-- Existing published LB identifiers remain stable across quotes, ratings and tariffs.
CREATE TABLE insurance_providers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE CHECK(code ~ '^[a-z][a-z0-9_]{1,39}$'),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 90),
 name_ar text NOT NULL CHECK(length(trim(name_ar)) BETWEEN 2 AND 90),
 source text NOT NULL CHECK(source ~ '^https://[^[:space:]]+$'),
 covers text NOT NULL CHECK(covers ~ '^[bmta]{1,4}$'),
 active boolean NOT NULL DEFAULT false,
 valid_through date,
 checked_at timestamptz,
 revision integer NOT NULL DEFAULT 0,
 CHECK(revision=0 OR (valid_through IS NOT NULL AND checked_at IS NOT NULL))
);
CREATE UNIQUE INDEX insurance_name ON insurance_providers(lower(trim(name)));
INSERT INTO insurance_providers(code,name,name_ar,source,covers,active)
SELECT code,name,name,source,covers,true FROM (VALUES
 ('adir','ADIR','https://car.adirinsurance.com/','bmta'),
 ('cumberland','Cumberland','https://www.cumberland.com.lb/products/motor-insurance/','a'),
 ('fidelity','Fidelity','https://fidelity.com.lb/en/Products/Auto/Motor-Third-Party-Liability-Private-Car','m'),
 ('libano','Libano-Suisse','https://libano-suisse.com/english/products/individuals/motor-insurance','bmta'),
 ('medgulf','MEDGULF','https://www.medgulf.com.lb/products/details/26/motor-vehicle-insurance','bmta')
) seed(code,name,source,covers) WHERE (SELECT installation_market.code FROM installation_market)='LB';
ALTER TABLE insurance_terms ADD CONSTRAINT company_in_directory FOREIGN KEY(company) REFERENCES insurance_providers(code);
CREATE VIEW listed_insurers WITH (security_invoker=true) AS
 SELECT * FROM insurance_providers WHERE active AND
 (valid_through IS NULL OR valid_through >= (now() AT TIME ZONE 'Asia/Beirut')::date);

CREATE FUNCTION owner_insurer(actor uuid,target uuid,seen integer,entry jsonb) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); old insurance_providers%ROWTYPE; current_row insurance_providers%ROWTYPE;
 suspended integer:=0; today date:=(now() AT TIME ZONE 'Asia/Beirut')::date;
BEGIN
 IF (entry->>'active')::boolean AND (entry->>'until')::date<today THEN
  RAISE EXCEPTION 'expired listing' USING ERRCODE='22023';
 END IF;
 IF seen=-1 THEN
  INSERT INTO insurance_providers(id,code,name,name_ar,source,covers,active,valid_through,checked_at,revision)
  VALUES(target,'lb_'||replace(target::text,'-',''),entry->>'name',entry->>'nameAr',entry->>'source',
   entry->>'covers',(entry->>'active')::boolean,(entry->>'until')::date,now(),1) RETURNING * INTO current_row;
 ELSE
  SELECT * INTO STRICT old FROM insurance_providers WHERE id=target FOR UPDATE;
  -- A different legal entity must never inherit ratings, saved quotes or old prices.
  IF old.revision<>seen OR old.name<>entry->>'name' THEN RAISE EXCEPTION 'conflict' USING ERRCODE='40001'; END IF;
  UPDATE insurance_providers SET name_ar=entry->>'nameAr',source=entry->>'source',covers=entry->>'covers',
   active=(entry->>'active')::boolean,valid_through=(entry->>'until')::date,checked_at=now(),revision=revision+1
   WHERE id=target RETURNING * INTO current_row;
  -- Removing an application is a withdrawal. Restoring it needs an explicit tariff review.
  UPDATE insurance_terms SET active=false,revision=revision+1 WHERE company=old.code AND active
   AND (NOT current_row.active OR strpos(current_row.covers,cover)=0 OR old.valid_through<today);
  GET DIAGNOSTICS suspended=ROW_COUNT;
 END IF;
 PERFORM log_admin(actor,who,'owner_insurer',target,jsonb_build_object('name',current_row.name,'before',to_jsonb(old),'after',to_jsonb(current_row),'suspended',suspended));
 RETURN current_row.revision;
END $$;

-- Serialize tariff writes with directory withdrawals in a consistent order.
CREATE FUNCTION owner_plan_rate(actor uuid,target uuid,seen integer,entry jsonb) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); company_row insurance_providers%ROWTYPE;
BEGIN
 SELECT * INTO company_row FROM insurance_providers WHERE code=entry->>'company' FOR SHARE;
 IF NOT FOUND OR ((entry->>'active')::boolean AND (
  NOT company_row.active OR strpos(company_row.covers,entry->>'cover')=0 OR
  company_row.valid_through<(now() AT TIME ZONE 'Asia/Beirut')::date))
 THEN RAISE EXCEPTION 'company or plan unavailable' USING ERRCODE='22023'; END IF;
 RETURN owner_tariff(actor,target,seen,entry);
END $$;
REVOKE EXECUTE ON FUNCTION owner_insurer(uuid,uuid,integer,jsonb),owner_plan_rate(uuid,uuid,integer,jsonb) FROM PUBLIC;
COMMIT;
