BEGIN;
-- The people who run the site. Access starts from a link that only the server's owner can print, belongs to one
-- device, and ends by itself after thirty days. Nobody becomes an admin from a screen.
CREATE TABLE admins(
 account_id uuid PRIMARY KEY REFERENCES accounts(id),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 60),
 granted_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 CHECK(expires_at>granted_at)
);
CREATE TABLE admin_invites(
 token_hash bytea PRIMARY KEY CHECK(octet_length(token_hash)=32),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 60),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL CHECK(expires_at>created_at),
 used_by uuid REFERENCES accounts(id),
 used_at timestamptz,
 CHECK((used_by IS NULL)=(used_at IS NULL))
);
-- Who decided what. Never holds a customer's name, number or address, and nothing in it can be changed.
CREATE TABLE admin_actions(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid NOT NULL REFERENCES accounts(id),
 actor_name text NOT NULL,
 action text NOT NULL CHECK(action ~ '^[a-z_]{2,40}$'),
 subject_id uuid,
 detail jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(detail)='object'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '% keeps its history',TG_TABLE_NAME USING ERRCODE='42501'; END $$;
CREATE TRIGGER admin_actions_stay BEFORE UPDATE OR DELETE OR TRUNCATE ON admin_actions FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- The admin's name, held true until the transaction ends. Every function below asks this first.
CREATE FUNCTION admin_name(p_actor uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE who text;
BEGIN
 SELECT a.name INTO who FROM admins a JOIN accounts c ON c.id=a.account_id WHERE a.account_id=p_actor AND a.revoked_at IS NULL AND a.expires_at>now() AND c.status='active' FOR SHARE OF a;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 RETURN who;
END $$;
CREATE FUNCTION log_admin(p_actor uuid,p_name text,p_action text,p_subject uuid,p_detail jsonb) RETURNS void LANGUAGE sql AS $$
 INSERT INTO admin_actions(actor_id,actor_name,action,subject_id,detail) VALUES(p_actor,p_name,p_action,p_subject,p_detail);
$$;
CREATE FUNCTION redeem_admin_invite(p_hash bytea,p_account uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE who text;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_account AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 UPDATE admin_invites SET used_by=p_account,used_at=now() WHERE token_hash=p_hash AND used_at IS NULL AND expires_at>now() RETURNING name INTO who;
 IF who IS NULL THEN RAISE EXCEPTION 'invite unavailable' USING ERRCODE='P0002'; END IF;
 INSERT INTO admins(account_id,name,expires_at) VALUES(p_account,who,now()+interval '30 days')
  ON CONFLICT(account_id) DO UPDATE SET name=excluded.name,granted_at=now(),expires_at=excluded.expires_at,revoked_at=NULL;
 PERFORM log_admin(p_account,who,'admin_joined',p_account,'{}');
 RETURN who;
END $$;
CREATE FUNCTION revoke_admin(p_actor uuid,p_account uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); gone text;
BEGIN
 UPDATE admins SET revoked_at=now() WHERE account_id=p_account AND revoked_at IS NULL RETURNING name INTO gone;
 IF gone IS NULL THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 PERFORM log_admin(p_actor,who,'admin_revoked',p_account,jsonb_build_object('name',gone));
END $$;

-- Fit. A person's newest decision stands: contrary evidence is retired, never deleted, so nothing contradicts itself.
ALTER TABLE fitment_evidence ADD COLUMN reviewed_by uuid REFERENCES accounts(id), ADD COLUMN reviewed_at timestamptz;
CREATE FUNCTION review_fitment(p_actor uuid,p_part uuid,p_variants uuid[],p_status text,p_source text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); n integer;
BEGIN
 IF coalesce(cardinality(p_variants),0)=0 OR p_status IS NULL OR p_status NOT IN ('verified','incompatible') OR length(trim(coalesce(p_source,'')))<5 THEN RAISE EXCEPTION 'invalid review' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM parts WHERE id=p_part;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('fitment:'||p_part,0));
 UPDATE fitment_evidence SET active=false WHERE part_id=p_part AND variant_id=ANY(p_variants) AND active AND status<>p_status;
 INSERT INTO fitment_evidence(id,part_id,variant_id,source,revision,status,active,reviewed,reviewed_by,reviewed_at)
  SELECT gen_random_uuid(),p_part,x,trim(p_source),to_char(now() AT TIME ZONE 'Asia/Beirut','YYYY-MM-DD'),p_status,true,true,p_actor,now() FROM (SELECT DISTINCT unnest(p_variants)) u(x)
  ON CONFLICT(part_id,variant_id,source,revision) DO UPDATE SET status=excluded.status,active=true,reviewed=true,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at;
 GET DIAGNOSTICS n=ROW_COUNT;
 PERFORM log_admin(p_actor,who,CASE p_status WHEN 'verified' THEN 'fit_confirmed' ELSE 'fit_ruled_out' END,p_part,jsonb_build_object('cars',n,'source',trim(p_source)));
 RETURN n;
END $$;
CREATE FUNCTION retract_fitment(p_actor uuid,p_part uuid,p_variants uuid[]) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); n integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('fitment:'||p_part,0));
 WITH gone AS (UPDATE fitment_evidence SET active=false WHERE part_id=p_part AND variant_id=ANY(p_variants) AND active AND reviewed RETURNING variant_id)
  SELECT count(DISTINCT variant_id) INTO n FROM gone;
 IF n=0 THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 PERFORM log_admin(p_actor,who,'fit_retracted',p_part,jsonb_build_object('cars',n));
 RETURN n;
END $$;

-- Parts that suppliers typed in themselves wait for someone to read them. A hidden part cannot be put on sale.
ALTER TABLE parts ADD COLUMN checked_at timestamptz, ADD COLUMN hidden_at timestamptz;
CREATE INDEX parts_unchecked ON parts(id) WHERE added_by IS NOT NULL AND checked_at IS NULL AND hidden_at IS NULL;
-- No description leaves the one that is there.
CREATE FUNCTION save_part_details(p_actor uuid,p_part uuid,p_kind text,p_maker text,p_number text,p_description text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); p parts%ROWTYPE; maker uuid; twin uuid;
BEGIN
 -- The same lock as a supplier adding a part, so neither can create the other's double.
 PERFORM pg_advisory_xact_lock(hashtextextended('catalogue-add',0));
 SELECT * INTO p FROM parts WHERE id=p_part FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF p_kind IS NULL OR p_maker IS NULL OR (p.numbered AND p_number IS NULL) THEN RAISE EXCEPTION 'invalid part' USING ERRCODE='22023'; END IF;
 SELECT id INTO maker FROM manufacturers WHERE lower(name)=lower(p_maker) ORDER BY id LIMIT 1;
 IF maker IS NULL THEN INSERT INTO manufacturers(id,name) VALUES(gen_random_uuid(),p_maker) RETURNING id INTO maker; END IF;
 IF p.numbered THEN
  SELECT id INTO twin FROM parts WHERE manufacturer_id=maker AND numbered AND id<>p_part AND regexp_replace(upper(part_number),'[^A-Z0-9]','','g')=regexp_replace(upper(p_number),'[^A-Z0-9]','','g') LIMIT 1;
  IF twin IS NOT NULL THEN RAISE EXCEPTION 'part exists' USING ERRCODE='AP008',DETAIL=twin::text; END IF;
 END IF;
 UPDATE parts SET kind=p_kind,manufacturer_id=maker,part_number=CASE WHEN numbered THEN p_number ELSE part_number END,description=coalesce(p_description,description),checked_at=now() WHERE id=p_part;
 PERFORM log_admin(p_actor,who,'part_checked',p_part,jsonb_build_object('kind',p_kind,'maker',p_maker,'number',CASE WHEN p.numbered THEN p_number END));
END $$;
CREATE FUNCTION set_part_hidden(p_actor uuid,p_part uuid,p_hidden boolean) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); p parts%ROWTYPE;
BEGIN
 IF p_hidden THEN
  -- Stock first, then offers, then the part: the order in which everyone else takes them.
  PERFORM 1 FROM inventory i JOIN supplier_offers o ON o.id=i.offer_id WHERE o.part_id=p_part AND o.status='active' ORDER BY i.offer_id FOR UPDATE OF i;
 END IF;
 UPDATE parts SET hidden_at=CASE WHEN p_hidden THEN now() END WHERE id=p_part AND (hidden_at IS NULL)=p_hidden RETURNING * INTO p;
 IF NOT FOUND THEN RAISE EXCEPTION 'nothing to change' USING ERRCODE='40001'; END IF;
 IF p_hidden THEN
  WITH stopped AS (UPDATE supplier_offers SET status='paused',version=version+1,updated_at=now() WHERE part_id=p_part AND status='active' RETURNING id,version)
   INSERT INTO offer_status_events(offer_id,version,actor_id,previous_status,next_status) SELECT id,version,p_actor,'active','paused' FROM stopped;
 END IF;
 PERFORM log_admin(p_actor,who,CASE WHEN p_hidden THEN 'part_hidden' ELSE 'part_shown' END,p_part,jsonb_build_object('kind',p.kind,'number',CASE WHEN p.numbered THEN p.part_number END));
END $$;
CREATE FUNCTION refuse_hidden_part() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM parts WHERE id=NEW.part_id AND hidden_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'part is hidden' USING ERRCODE='AP007'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER hidden_part_stays_off BEFORE INSERT OR UPDATE OF status ON supplier_offers FOR EACH ROW WHEN (NEW.status='active') EXECUTE FUNCTION refuse_hidden_part();

-- Suppliers
CREATE FUNCTION add_supplier(p_actor uuid,p_id uuid,p_name text,p_phone text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); twin uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('supplier-add',0));
 SELECT id INTO twin FROM organizations WHERE lower(name)=lower(p_name) LIMIT 1;
 IF twin IS NOT NULL THEN RAISE EXCEPTION 'supplier exists' USING ERRCODE='AP008',DETAIL=twin::text; END IF;
 INSERT INTO organizations(id,name,status,phone) VALUES(p_id,p_name,'active',p_phone);
 PERFORM log_admin(p_actor,who,'supplier_added',p_id,jsonb_build_object('name',p_name));
END $$;
CREATE FUNCTION invite_supplier(p_actor uuid,p_org uuid,p_hash bytea) RETURNS timestamptz LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); shop text; until timestamptz;
BEGIN
 SELECT name INTO shop FROM organizations WHERE id=p_org AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 INSERT INTO supplier_invites(token_hash,organization_id,expires_at) VALUES(p_hash,p_org,now()+interval '7 days') RETURNING expires_at INTO until;
 PERFORM log_admin(p_actor,who,'supplier_invited',p_org,jsonb_build_object('name',shop));
 RETURN until;
END $$;
CREATE FUNCTION set_supplier_status(p_actor uuid,p_org uuid,p_status text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); shop text;
BEGIN
 IF p_status IS NULL OR p_status NOT IN ('active','suspended') THEN RAISE EXCEPTION 'invalid status' USING ERRCODE='22023'; END IF;
 UPDATE organizations SET status=p_status WHERE id=p_org AND status<>p_status RETURNING name INTO shop;
 IF shop IS NULL THEN RAISE EXCEPTION 'nothing to change' USING ERRCODE='40001'; END IF;
 PERFORM log_admin(p_actor,who,CASE p_status WHEN 'active' THEN 'supplier_resumed' ELSE 'supplier_suspended' END,p_org,jsonb_build_object('name',shop));
END $$;
-- For a lost phone. Links and codes not used yet stop too: the lost phone may have made one.
CREATE FUNCTION remove_supplier_device(p_actor uuid,p_org uuid,p_account uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor);
BEGIN
 DELETE FROM memberships WHERE account_id=p_account AND organization_id=p_org AND role='supplier';
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 DELETE FROM supplier_invites WHERE organization_id=p_org AND used_at IS NULL;
 PERFORM log_admin(p_actor,who,'device_removed',p_org,(SELECT jsonb_build_object('name',name) FROM organizations WHERE id=p_org));
END $$;

-- An order that stopped moving. Only before it ships: after that the part is on the road and the money is not ours to judge.
ALTER TABLE cod_order_events DROP CONSTRAINT cod_order_events_step_check;
ALTER TABLE cod_order_events ADD CONSTRAINT cod_order_events_step_check
 CHECK(step IN ('placed','confirmed','agreed','shipped','delivered','declined','cancelled','closed'));
CREATE FUNCTION close_cod_order(p_actor uuid,p_order uuid,p_version bigint) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor); v orders%ROWTYPE; org uuid;
BEGIN
 SELECT * INTO v FROM orders WHERE id=p_order FOR UPDATE;
 SELECT organization_id INTO org FROM cod_orders WHERE order_id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF p_version IS NULL OR v.version<>p_version OR v.state<>'processing' THEN RAISE EXCEPTION 'stale order' USING ERRCODE='40001'; END IF;
 PERFORM settle_cod_reservation(p_order,false);
 UPDATE orders SET state='cancelled',version=version+1 WHERE id=p_order;
 INSERT INTO cod_order_events(order_id,version,step,actor_id) VALUES(p_order,v.version+1,'closed',p_actor);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(gen_random_uuid(),p_order,'order.cod_closed',jsonb_build_object('orderId',p_order));
 PERFORM log_admin(p_actor,who,'order_closed',p_order,(SELECT jsonb_build_object('name',name) FROM organizations WHERE id=org));
END $$;

-- What people looked for and did not find. Words and a count: not who, and not when each time.
CREATE TABLE missed_searches(
 term text PRIMARY KEY CHECK(length(term) BETWEEN 2 AND 40),
 times integer NOT NULL DEFAULT 1 CHECK(times>0),
 last_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX missed_searches_age ON missed_searches(last_at);
CREATE FUNCTION note_missed_search(p_term text) RETURNS void LANGUAGE sql AS $$
 DELETE FROM missed_searches WHERE last_at<now()-interval '90 days';
 INSERT INTO missed_searches(term) SELECT p_term WHERE (SELECT count(*) FROM missed_searches)<5000 OR EXISTS(SELECT 1 FROM missed_searches WHERE term=p_term)
  ON CONFLICT(term) DO UPDATE SET times=missed_searches.times+1,last_at=now();
$$;
CREATE FUNCTION forget_missed_search(p_actor uuid,p_term text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who text:=admin_name(p_actor);
BEGIN
 DELETE FROM missed_searches WHERE term=p_term;
 IF FOUND THEN PERFORM log_admin(p_actor,who,'search_handled',NULL,jsonb_build_object('term',p_term)); END IF;
END $$;

-- A closed order is told to both sides, each in their own words.
ALTER TABLE push_deliveries DROP CONSTRAINT push_deliveries_notice_check;
ALTER TABLE push_deliveries ADD CONSTRAINT push_deliveries_notice_check
 CHECK(notice IN ('hello','placed','agreed','cancelled','confirmed','shipped','declined','closed','stopped'));
CREATE OR REPLACE FUNCTION queue_push(p_limit integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
 WITH fresh AS (
  SELECT o.id,o.aggregate_id,replace(replace(o.event_type,'order.cod_',''),'order.','') AS notice FROM outbox o
  WHERE o.event_type IN ('order.cod_placed','order.cod_agreed','order.cancelled','order.cod_confirmed','order.cod_shipped','order.cod_declined','order.cod_closed')
   AND o.created_at>now()-interval '1 day'
   AND NOT EXISTS(SELECT 1 FROM processed_events p WHERE p.consumer='push' AND p.event_id=o.id)
  ORDER BY o.created_at,o.id LIMIT p_limit FOR UPDATE SKIP LOCKED
 ),mine AS (
  INSERT INTO processed_events(consumer,event_id) SELECT 'push',id FROM fresh ON CONFLICT DO NOTHING RETURNING event_id
 ),told AS (
  SELECT f.notice,f.aggregate_id AS order_id,b.buyer_id AS account_id FROM fresh f JOIN mine ON mine.event_id=f.id JOIN cod_orders c ON c.order_id=f.aggregate_id JOIN orders b ON b.id=c.order_id
   WHERE f.notice IN ('confirmed','shipped','declined','closed')
  UNION
  SELECT CASE f.notice WHEN 'closed' THEN 'stopped' ELSE f.notice END,f.aggregate_id,m.account_id FROM fresh f JOIN mine ON mine.event_id=f.id JOIN cod_orders c ON c.order_id=f.aggregate_id JOIN memberships m ON m.organization_id=c.organization_id AND m.role='supplier'
   WHERE f.notice IN ('placed','agreed','cancelled','closed')
 )
 INSERT INTO push_deliveries(subscription_id,notice,order_id) SELECT s.id,told.notice,told.order_id FROM told JOIN push_subscriptions s ON s.account_id=told.account_id;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;

DO $$ DECLARE f text; BEGIN
 FOREACH f IN ARRAY ARRAY['admin_name','log_admin','redeem_admin_invite','revoke_admin','review_fitment','retract_fitment','save_part_details','set_part_hidden','add_supplier','invite_supplier','set_supplier_status','remove_supplier_device','close_cod_order','note_missed_search','forget_missed_search'] LOOP
  EXECUTE (SELECT string_agg(format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC',oid::regprocedure),';') FROM pg_proc WHERE proname=f AND pronamespace=current_schema()::regnamespace);
 END LOOP;
END $$;
COMMIT;
