BEGIN;
CREATE TABLE part_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 vehicle_id uuid NOT NULL REFERENCES vehicles(id),
 kind text NOT NULL CHECK(length(kind) BETWEEN 1 AND 50),
 reference text NOT NULL DEFAULT '' CHECK(reference='' OR reference ~ '^[A-Z0-9]{3,32}$'),
 opened_at timestamptz NOT NULL DEFAULT now(),
 closed_at timestamptz
);
CREATE UNIQUE INDEX one_open_request ON part_requests(vehicle_id,kind,reference) WHERE closed_at IS NULL;
CREATE INDEX recent_requests ON part_requests(opened_at DESC,id) WHERE closed_at IS NULL;
CREATE TABLE request_replies(
 request_id uuid NOT NULL REFERENCES part_requests(id),
 offer_id uuid NOT NULL REFERENCES supplier_offers(id),
 version integer NOT NULL,
 quoted_minor bigint NOT NULL CHECK(quoted_minor>0),
 replied_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(request_id,offer_id)
);
CREATE TRIGGER reply_history BEFORE UPDATE OR DELETE OR TRUNCATE ON request_replies FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

CREATE FUNCTION request_part(actor uuid, vehicle uuid, category text, ref text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE ticket uuid;
BEGIN
 PERFORM 1 FROM accounts WHERE id=actor AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM vehicles WHERE id=vehicle AND owner_id=actor AND archived_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='42501'; END IF;
 UPDATE part_requests SET closed_at=now() WHERE vehicle_id=vehicle AND closed_at IS NULL AND opened_at<=now()-interval '30 days';
 SELECT id INTO ticket FROM part_requests WHERE vehicle_id=vehicle AND kind=category AND reference=ref AND closed_at IS NULL;
 IF FOUND THEN RETURN ticket; END IF;
 IF (SELECT count(*) FROM part_requests r JOIN vehicles v ON v.id=r.vehicle_id WHERE v.owner_id=actor AND v.archived_at IS NULL AND r.closed_at IS NULL AND r.opened_at>now()-interval '30 days')>=20
 THEN RAISE EXCEPTION 'limit' USING ERRCODE='54000'; END IF;
 INSERT INTO part_requests(vehicle_id,kind,reference) VALUES(vehicle,category,ref) RETURNING id INTO ticket;
 RETURN ticket;
END $$;

-- A reply carries a price snapshot. It neither locks the price nor adds a fitment claim.
CREATE FUNCTION answer_request(actor uuid, ticket uuid, target uuid, seen integer) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v uuid; category text; answer uuid;
BEGIN
 SELECT c.variant_id,r.kind INTO STRICT v,category FROM part_requests r JOIN vehicles c ON c.id=r.vehicle_id
 WHERE r.id=ticket AND r.closed_at IS NULL AND r.opened_at>now()-interval '30 days' AND c.archived_at IS NULL AND c.owner_id<>actor FOR UPDATE OF r;
 INSERT INTO request_replies(request_id,offer_id,version,quoted_minor)
 SELECT ticket,o.id,o.version,o.unit_minor FROM supplier_offers o
 JOIN inventory i ON i.offer_id=o.id AND i.on_hand>i.reserved
 JOIN organizations s ON s.id=o.organization_id AND s.status='active'
 JOIN memberships m ON m.organization_id=s.id AND m.role='supplier' AND m.account_id=actor
 JOIN parts p ON p.id=o.part_id AND p.kind=category AND p.hidden_at IS NULL
 WHERE o.id=target AND o.status='active' AND o.currency='USD' AND o.version=seen
 AND NOT EXISTS (SELECT 1 FROM fitment_evidence f WHERE f.part_id=p.id AND f.variant_id=v AND f.active AND f.reviewed AND f.status='incompatible')
 RETURNING offer_id INTO answer;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 RETURN answer;
END $$;
REVOKE EXECUTE ON FUNCTION request_part(uuid,uuid,text,text),answer_request(uuid,uuid,uuid,integer) FROM PUBLIC;
COMMIT;
