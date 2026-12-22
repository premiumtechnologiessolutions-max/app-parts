BEGIN;
-- The driver's own book about their car. Everything in it is their word: nobody checked it, and every screen that shows
-- it to someone else says so. Days are days in Lebanon.
ALTER TABLE maintenance_records
 ADD COLUMN topic text NOT NULL DEFAULT 'other' CHECK(topic ~ '^[a-z_]{2,30}$'),
 ADD COLUMN cost_minor integer CHECK(cost_minor BETWEEN 0 AND 99999999),
 ALTER COLUMN description DROP NOT NULL;
-- What the driver read off the dashboard between two entries.
CREATE TABLE odometer_readings(
 vehicle_id uuid NOT NULL REFERENCES vehicles(id),
 read_on date NOT NULL,
 km integer NOT NULL CHECK(km BETWEEN 0 AND 2000000),
 PRIMARY KEY(vehicle_id,read_on)
);
CREATE FUNCTION odometer_log(p_vehicle uuid) RETURNS TABLE(read_on date,km integer) LANGUAGE sql STABLE AS $$
 SELECT r.read_on,r.km FROM odometer_readings r WHERE r.vehicle_id=p_vehicle
 UNION ALL
 SELECT (m.performed_at AT TIME ZONE 'Asia/Beirut')::date,m.odometer_km FROM maintenance_records m WHERE m.vehicle_id=p_vehicle AND m.odometer_km IS NOT NULL;
$$;
-- The newest reading and the pace since the oldest one of the last year and a half. Two readings less than two weeks
-- apart say nothing about a pace, and neither does one that no car could keep up.
CREATE FUNCTION car_odometer(p_vehicle uuid) RETURNS TABLE(km integer,read_on date,per_day numeric) LANGUAGE sql STABLE AS $$
 WITH log AS (SELECT l.read_on,max(l.km) AS km FROM odometer_log(p_vehicle) l GROUP BY l.read_on),
  newest AS (SELECT * FROM log ORDER BY read_on DESC LIMIT 1),
  older AS (SELECT l.* FROM log l,newest n WHERE l.read_on BETWEEN n.read_on-550 AND n.read_on-14 AND l.km<=n.km ORDER BY l.read_on LIMIT 1),
  pace AS (SELECT round((n.km-o.km)::numeric/(n.read_on-o.read_on),1) AS per_day FROM newest n,older o)
 SELECT n.km,n.read_on,(SELECT p.per_day FROM pace p WHERE p.per_day<=1000) FROM newest n;
$$;

-- What comes next: at a day, at a number of kilometres, or whichever is first. One line per thing and car.
CREATE TABLE car_reminders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 vehicle_id uuid NOT NULL REFERENCES vehicles(id),
 topic text NOT NULL CHECK(topic ~ '^[a-z_]{2,30}$'),
 label text NOT NULL DEFAULT '' CHECK(length(label)<=80),
 due_on date,
 due_km integer CHECK(due_km BETWEEN 1 AND 2300000),
 every_km integer CHECK(every_km BETWEEN 500 AND 300000),
 every_months integer CHECK(every_months BETWEEN 1 AND 120),
 -- The last thing this device's owner was told about it. Each state is told once.
 told text NOT NULL DEFAULT 'none' CHECK(told IN ('none','soon','late')),
 checked_on date,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(vehicle_id,topic,label),
 CHECK(due_on IS NOT NULL OR due_km IS NOT NULL)
);
CREATE INDEX car_reminders_to_check ON car_reminders(checked_on NULLS FIRST,vehicle_id) WHERE told<>'late';

-- Holds the car until the transaction ends, so two taps cannot write over each other.
CREATE FUNCTION own_car(p_owner uuid,p_vehicle uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM vehicles WHERE id=p_vehicle AND owner_id=p_owner AND archived_at IS NULL FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
END $$;
CREATE FUNCTION today_here() RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'Asia/Beirut')::date $$;
CREATE FUNCTION keep_reminder(p_vehicle uuid,p_topic text,p_label text,p_due_on date,p_due_km integer,p_every_km integer,p_every_months integer) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF p_due_on IS NULL AND p_due_km IS NULL THEN
  DELETE FROM car_reminders WHERE vehicle_id=p_vehicle AND topic=p_topic AND label=p_label;
  RETURN;
 END IF;
 IF (SELECT count(*) FROM car_reminders WHERE vehicle_id=p_vehicle AND (topic,label)<>(p_topic,p_label))>=40 THEN RAISE EXCEPTION 'too many' USING ERRCODE='54000'; END IF;
 INSERT INTO car_reminders(vehicle_id,topic,label,due_on,due_km,every_km,every_months) VALUES(p_vehicle,p_topic,p_label,p_due_on,p_due_km,p_every_km,p_every_months)
  ON CONFLICT(vehicle_id,topic,label) DO UPDATE SET due_on=excluded.due_on,due_km=excluded.due_km,every_km=excluded.every_km,every_months=excluded.every_months,told='none',checked_on=NULL;
END $$;
-- An odometer only goes up, so a reading that says otherwise is a slip of the finger. The reading in its way is named.
CREATE FUNCTION add_car_entry(p_owner uuid,p_vehicle uuid,p_topic text,p_label text,p_note text,p_on date,p_km integer,p_cost integer,p_every_km integer,p_every_months integer) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE made uuid:=gen_random_uuid(); clash record;
BEGIN
 PERFORM own_car(p_owner,p_vehicle);
 IF p_on IS NULL OR p_on>today_here() THEN RAISE EXCEPTION 'invalid day' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM maintenance_records WHERE vehicle_id=p_vehicle)>=1000 THEN RAISE EXCEPTION 'too many' USING ERRCODE='54000'; END IF;
 IF p_km IS NOT NULL THEN
  SELECT l.km,l.read_on INTO clash FROM odometer_log(p_vehicle) l WHERE (l.read_on<p_on AND l.km>p_km) OR (l.read_on>p_on AND l.km<p_km) ORDER BY abs(l.read_on-p_on) LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'odometer goes up' USING ERRCODE='AP009',DETAIL=jsonb_build_object('km',clash.km,'on',clash.read_on)::text; END IF;
 END IF;
 INSERT INTO maintenance_records(id,vehicle_id,performed_at,category,description,odometer_km,topic,cost_minor)
  VALUES(made,p_vehicle,p_on::timestamp AT TIME ZONE 'Asia/Beirut',coalesce(nullif(p_label,''),p_topic),nullif(p_note,''),p_km,p_topic,p_cost);
 -- Something written down late, after a newer one, is history and moves no reminder.
 IF NOT EXISTS(SELECT 1 FROM maintenance_records m WHERE m.vehicle_id=p_vehicle AND m.topic=p_topic AND (p_topic<>'other' OR m.category=p_label) AND m.performed_at>p_on::timestamp AT TIME ZONE 'Asia/Beirut') THEN
  PERFORM keep_reminder(p_vehicle,p_topic,p_label,(p_on+make_interval(months=>p_every_months))::date,p_km+p_every_km,p_every_km,p_every_months);
 END IF;
 RETURN made;
END $$;
-- A reminder that came from this entry falls back to the one before it, or goes with it.
CREATE FUNCTION remove_car_entry(p_owner uuid,p_vehicle uuid,p_entry uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE gone maintenance_records%ROWTYPE; r car_reminders%ROWTYPE; before maintenance_records%ROWTYPE; tag text;
BEGIN
 PERFORM own_car(p_owner,p_vehicle);
 DELETE FROM maintenance_records WHERE id=p_entry AND vehicle_id=p_vehicle RETURNING * INTO gone;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 tag:=CASE WHEN gone.topic='other' THEN gone.category ELSE '' END;
 SELECT * INTO r FROM car_reminders WHERE vehicle_id=p_vehicle AND topic=gone.topic AND label=tag;
 IF NOT FOUND THEN RETURN; END IF;
 IF r.due_km IS NOT DISTINCT FROM gone.odometer_km+r.every_km AND r.due_on IS NOT DISTINCT FROM ((gone.performed_at AT TIME ZONE 'Asia/Beirut')::date+make_interval(months=>r.every_months))::date THEN
  SELECT * INTO before FROM maintenance_records WHERE vehicle_id=p_vehicle AND topic=gone.topic AND (gone.topic<>'other' OR category=tag) ORDER BY performed_at DESC,created_at DESC LIMIT 1;
  PERFORM keep_reminder(p_vehicle,gone.topic,tag,((before.performed_at AT TIME ZONE 'Asia/Beirut')::date+make_interval(months=>r.every_months))::date,before.odometer_km+r.every_km,r.every_km,r.every_months);
 END IF;
END $$;
-- Set by hand: the last day of a paper, or anything else. What was paid for it goes into the book.
CREATE FUNCTION set_car_reminder(p_owner uuid,p_vehicle uuid,p_topic text,p_label text,p_due_on date,p_due_km integer,p_every_months integer,p_cost integer) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM own_car(p_owner,p_vehicle);
 IF (p_due_on IS NULL AND p_due_km IS NULL) OR p_due_on<=today_here() THEN RAISE EXCEPTION 'invalid day' USING ERRCODE='22023'; END IF;
 PERFORM keep_reminder(p_vehicle,p_topic,p_label,p_due_on,p_due_km,NULL,p_every_months);
 IF p_cost IS NOT NULL THEN
  INSERT INTO maintenance_records(id,vehicle_id,performed_at,category,topic,cost_minor) VALUES(gen_random_uuid(),p_vehicle,today_here()::timestamp AT TIME ZONE 'Asia/Beirut',coalesce(nullif(p_label,''),p_topic),p_topic,p_cost);
 END IF;
END $$;
-- Today's reading corrects a wrong one from before, but never contradicts work that was written down.
CREATE FUNCTION set_odometer(p_owner uuid,p_vehicle uuid,p_km integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE clash record;
BEGIN
 PERFORM own_car(p_owner,p_vehicle);
 SELECT m.odometer_km AS km,(m.performed_at AT TIME ZONE 'Asia/Beirut')::date AS read_on INTO clash FROM maintenance_records m WHERE m.vehicle_id=p_vehicle AND m.odometer_km>p_km ORDER BY m.performed_at DESC LIMIT 1;
 IF FOUND THEN RAISE EXCEPTION 'odometer goes up' USING ERRCODE='AP009',DETAIL=jsonb_build_object('km',clash.km,'on',clash.read_on)::text; END IF;
 DELETE FROM odometer_readings WHERE vehicle_id=p_vehicle AND km>p_km;
 INSERT INTO odometer_readings(vehicle_id,read_on,km) VALUES(p_vehicle,today_here(),p_km) ON CONFLICT(vehicle_id,read_on) DO UPDATE SET km=excluded.km;
 -- A new reading changes what is near, so it is looked at again today.
 UPDATE car_reminders SET checked_on=NULL WHERE vehicle_id=p_vehicle AND due_km IS NOT NULL;
END $$;

-- A link that shows a car's book to a buyer: the car, what was done, when and at how many kilometres. No name, no
-- costs and no notes. It works until its owner stops it or removes the car.
CREATE TABLE car_shares(
 vehicle_id uuid PRIMARY KEY REFERENCES vehicles(id),
 token text NOT NULL UNIQUE CHECK(token ~ '^[A-Za-z0-9_-]{22}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);

-- The driver's own people: the mechanic they trust, the tow truck that came last time.
CREATE TABLE my_contacts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES accounts(id),
 kind text NOT NULL CHECK(kind ~ '^[a-z_]{2,30}$'),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 60),
 phone text NOT NULL CHECK(phone ~ '^\+961[0-9]{7,8}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner_id,phone)
);

-- Garages, tow trucks and the rest. A customer can suggest one; nobody sees it until an admin has called the number.
CREATE TABLE service_places(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kinds text[] NOT NULL CHECK(cardinality(kinds) BETWEEN 1 AND 6),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 80),
 governorate text NOT NULL,
 area text NOT NULL CHECK(length(trim(area)) BETWEEN 2 AND 60),
 phone text NOT NULL UNIQUE CHECK(phone ~ '^\+961[0-9]{7,8}$'),
 comes boolean NOT NULL DEFAULT false,
 always boolean NOT NULL DEFAULT false,
 state text NOT NULL CHECK(state IN ('suggested','listed','hidden')),
 suggested_by uuid REFERENCES accounts(id),
 checked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(state<>'listed' OR checked_at IS NOT NULL)
);
CREATE INDEX service_places_listed ON service_places(governorate) WHERE state='listed';
CREATE INDEX service_places_suggested ON service_places(created_at) WHERE state='suggested';
-- Facts that can be checked with one call. There is no room here for opinions about people.
CREATE TABLE place_reports(
 place_id uuid NOT NULL REFERENCES service_places(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES accounts(id),
 reason text NOT NULL CHECK(reason IN ('wrong_number','closed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(place_id,account_id)
);
CREATE FUNCTION suggest_place(p_account uuid,p_kinds text[],p_name text,p_governorate text,p_area text,p_phone text,p_comes boolean,p_always boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('suggest-place:'||p_account,0));
 IF (SELECT count(*) FROM service_places WHERE suggested_by=p_account AND created_at>now()-interval '30 days')>=5 THEN RAISE EXCEPTION 'too many' USING ERRCODE='54000'; END IF;
 INSERT INTO service_places(kinds,name,governorate,area,phone,comes,always,state,suggested_by) VALUES(p_kinds,p_name,p_governorate,p_area,p_phone,p_comes,p_always,'suggested',p_account) ON CONFLICT(phone) DO NOTHING;
END $$;
-- Saving says "I called, and this is right": the place is listed, dated, and what was reported about it is settled.
CREATE FUNCTION save_place(p_actor uuid,p_place uuid,p_kinds text[],p_name text,p_governorate text,p_area text,p_phone text,p_comes boolean,p_always boolean) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); twin uuid; saved uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('place:'||p_phone,0));
 SELECT id INTO twin FROM service_places WHERE phone=p_phone AND id IS DISTINCT FROM p_place;
 IF twin IS NOT NULL THEN RAISE EXCEPTION 'place exists' USING ERRCODE='AP008',DETAIL=twin::text; END IF;
 IF p_place IS NULL THEN
  INSERT INTO service_places(kinds,name,governorate,area,phone,comes,always,state,checked_at) VALUES(p_kinds,p_name,p_governorate,p_area,p_phone,p_comes,p_always,'listed',now()) RETURNING id INTO saved;
 ELSE
  UPDATE service_places SET kinds=p_kinds,name=p_name,governorate=p_governorate,area=p_area,phone=p_phone,comes=p_comes,always=p_always,state='listed',checked_at=now() WHERE id=p_place RETURNING id INTO saved;
  IF saved IS NULL THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
  DELETE FROM place_reports WHERE place_id=saved;
 END IF;
 PERFORM log_admin(p_actor,who,'place_listed',saved,jsonb_build_object('name',p_name));
 RETURN saved;
END $$;
CREATE FUNCTION hide_place(p_actor uuid,p_place uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); shown text;
BEGIN
 UPDATE service_places SET state='hidden' WHERE id=p_place AND state<>'hidden' RETURNING name INTO shown;
 IF shown IS NULL THEN RAISE EXCEPTION 'nothing to change' USING ERRCODE='40001'; END IF;
 DELETE FROM place_reports WHERE place_id=p_place;
 PERFORM log_admin(p_actor,who,'place_hidden',p_place,jsonb_build_object('name',shown));
END $$;

-- One notice per car and round, however many things are due. `detail` lists them by topic: a lock screen is public.
ALTER TABLE push_deliveries
 ADD COLUMN vehicle_id uuid REFERENCES vehicles(id),
 ADD COLUMN detail jsonb,
 DROP CONSTRAINT push_deliveries_notice_check,
 DROP CONSTRAINT push_deliveries_check,
 ADD CONSTRAINT push_deliveries_notice_check
  CHECK(notice IN ('hello','placed','agreed','cancelled','confirmed','shipped','declined','closed','stopped','due')),
 ADD CONSTRAINT push_deliveries_subject_check CHECK((notice IN ('hello','due'))=(order_id IS NULL)),
 ADD CONSTRAINT push_deliveries_due_check CHECK((notice='due')=(vehicle_id IS NOT NULL) AND (notice='due')=(detail IS NOT NULL));
-- `p_ids` and `p_states` go together. Marking and queueing are one step, so nothing is told twice.
CREATE FUNCTION queue_due(p_ids uuid[],p_states text[]) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
 WITH now_due AS (
  UPDATE car_reminders r SET told=x.state FROM (SELECT * FROM unnest(p_ids,p_states) u(id,state)) x WHERE r.id=x.id AND r.told<>x.state AND r.told<>'late' RETURNING r.vehicle_id,r.topic,r.label,x.state
 ),per_car AS (
  SELECT vehicle_id,jsonb_agg(jsonb_build_object('topic',topic,'label',label,'state',state) ORDER BY state,topic,label) AS detail FROM now_due GROUP BY vehicle_id
 )
 INSERT INTO push_deliveries(subscription_id,notice,vehicle_id,detail) SELECT s.id,'due',c.vehicle_id,c.detail FROM per_car c JOIN vehicles v ON v.id=c.vehicle_id JOIN push_subscriptions s ON s.account_id=v.owner_id;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;

DO $$ DECLARE f text; BEGIN
 FOREACH f IN ARRAY ARRAY['odometer_log','car_odometer','own_car','today_here','keep_reminder','add_car_entry','remove_car_entry','set_car_reminder','set_odometer','suggest_place','save_place','hide_place','queue_due'] LOOP
  EXECUTE (SELECT string_agg(format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',oid::regprocedure),';') FROM pg_proc WHERE proname=f AND pronamespace=current_schema()::regnamespace);
 END LOOP;
END $$;
COMMIT;
