BEGIN;
-- Keep the picker, write guard, driver receipts and unanswered counts on one
-- eligibility rule. Archived requests retain their original price snapshots.
CREATE FUNCTION request_number(value text) RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT coalesce(catalogue_number(value),CASE WHEN value COLLATE "C" ~ '^[a-zA-Z ./_-]+$'
  THEN translate(upper(value COLLATE "C"),' ./_-','') END)
$$;
CREATE VIEW request_candidates WITH (security_invoker=true) AS
 SELECT r.id AS request_id,o.id AS offer_id,o.organization_id,o.version,o.unit_minor
 FROM part_requests r JOIN vehicles c ON c.id=r.vehicle_id
 JOIN parts p ON p.kind=r.kind AND p.hidden_at IS NULL
 JOIN supplier_offers o ON o.part_id=p.id AND o.status='active' AND o.currency='USD'
 JOIN organizations s ON s.id=o.organization_id AND s.status='active'
 JOIN inventory i ON i.offer_id=o.id AND i.on_hand>i.reserved
 WHERE (r.reference='' OR (p.numbered AND request_number(p.part_number)=r.reference)
   OR EXISTS (SELECT FROM current_numbers n WHERE n.part_id=p.id AND request_number(n.reference)=r.reference))
 AND NOT EXISTS (SELECT FROM fitment_evidence f WHERE f.part_id=p.id AND f.variant_id=c.variant_id AND f.active AND f.reviewed AND f.status='incompatible');

CREATE OR REPLACE FUNCTION answer_request(actor uuid, ticket uuid, target uuid, seen integer) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE answer uuid;
BEGIN
 PERFORM 1 FROM part_requests r JOIN vehicles c ON c.id=r.vehicle_id
 WHERE r.id=ticket AND r.closed_at IS NULL AND r.opened_at>now()-interval '30 days'
  AND c.archived_at IS NULL AND c.owner_id<>actor FOR UPDATE OF r;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 INSERT INTO request_replies(request_id,offer_id,version,quoted_minor)
 SELECT ticket,x.offer_id,x.version,x.unit_minor FROM request_candidates x
 JOIN memberships m ON m.organization_id=x.organization_id AND m.role='supplier' AND m.account_id=actor
 WHERE x.request_id=ticket AND x.offer_id=target AND x.version=seen
 RETURNING offer_id INTO answer;
 IF NOT FOUND THEN RAISE EXCEPTION 'unavailable' USING ERRCODE='P0002'; END IF;
 RETURN answer;
END $$;
REVOKE EXECUTE ON FUNCTION request_number(text) FROM PUBLIC;
COMMIT;
