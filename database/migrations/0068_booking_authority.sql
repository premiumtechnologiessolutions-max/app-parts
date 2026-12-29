BEGIN;
-- A checked phone number is insufficient authority to publish appointments.
CREATE FUNCTION owner_booking_access(actor uuid,place uuid,company uuid,seen timestamptz,until_day date,proof text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); listing service_places%ROWTYPE; permit uuid; ends timestamptz;
BEGIN
 SELECT * INTO STRICT listing FROM service_places WHERE id=place FOR SHARE;
 ends:=(until_day+1)::timestamp AT TIME ZONE 'Asia/Beirut';
 IF listing.state<>'listed' OR listing.checked_at IS NULL OR listing.checked_at IS DISTINCT FROM seen
 OR listing.kinds=ARRAY['tow'] OR ends IS NULL OR ends<=now() OR proof IS NULL OR length(trim(proof)) NOT BETWEEN 3 AND 100
 THEN RAISE EXCEPTION 'listing or authority invalid' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM organizations WHERE id=company AND status='active' FOR SHARE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM memberships WHERE account_id=actor AND organization_id=company)
 THEN RAISE EXCEPTION 'not available' USING ERRCODE='42501'; END IF;
 INSERT INTO service_mandates(place_id,organization_id,listing_checked_at,approved_by,evidence_ref,expires_at)
 VALUES(place,company,listing.checked_at,actor,proof,ends) RETURNING id INTO permit;
 PERFORM log_admin(actor,who,'booking_granted',place,jsonb_build_object('name',listing.name,'organization',company,'mandate',permit,'until',until_day));
 RETURN permit;
END $$;

CREATE FUNCTION owner_end_booking(actor uuid,place uuid,permit uuid)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE who text:=owner_name(actor); result uuid;
BEGIN
 UPDATE service_mandates SET revoked_at=now() WHERE id=permit AND place_id=place AND revoked_at IS NULL
 RETURNING id INTO STRICT result;
 -- Keep visit history. Existing reader logic derives unavailable on revocation.
 PERFORM log_admin(actor,who,'booking_revoked',place,jsonb_build_object('name',(SELECT name FROM service_places WHERE id=place),'mandate',permit));
 RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION owner_booking_access(uuid,uuid,uuid,timestamptz,date,text),owner_end_booking(uuid,uuid,uuid) FROM PUBLIC;
COMMIT;
