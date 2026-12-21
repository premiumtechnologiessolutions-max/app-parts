BEGIN;
CREATE FUNCTION settle_capture(p_provider text,p_event text,p_journal uuid,p_outbox uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE c capture_inbox%ROWTYPE; i payment_intents%ROWTYPE; o orders%ROWTYPE; r inventory_reservations%ROWTYPE; m payment_ledger_mapping%ROWTYPE; result text; reason text; oid uuid;
BEGIN
 SELECT * INTO c FROM capture_inbox WHERE provider=p_provider AND external_id=p_event FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'capture not found' USING ERRCODE='P0002'; END IF;
 SELECT outcome INTO result FROM capture_resolutions WHERE provider=p_provider AND external_id=p_event;
 IF FOUND THEN RETURN result; END IF;
 SELECT order_id INTO oid FROM payment_intents WHERE provider=c.provider AND provider_reference=c.reference;
 IF NOT FOUND THEN reason:='unknown_reference';
 ELSE
 SELECT * INTO o FROM orders WHERE id=oid FOR UPDATE;
 SELECT * INTO i FROM payment_intents WHERE order_id=oid FOR UPDATE;
 IF i.provider IS DISTINCT FROM c.provider OR i.provider_reference IS DISTINCT FROM c.reference OR i.currency<>c.currency OR i.amount_minor<>c.amount_minor THEN reason:='payment_mismatch';
 ELSIF o.state<>'pending_payment' OR i.state<>'submitted' THEN reason:='state_conflict';
 ELSIF (SELECT count(*) FROM order_lines WHERE order_id=oid)<>1 THEN reason:='unsupported_order';
 ELSE
 SELECT ir.* INTO r FROM inventory_reservations ir JOIN order_lines l ON l.reservation_id=ir.id WHERE l.order_id=oid FOR UPDATE OF ir;
 IF NOT FOUND OR r.state<>'active' OR r.expires_at<=clock_timestamp() THEN reason:='reservation_unavailable'; END IF;
 END IF;
 END IF;
 IF reason IS NOT NULL THEN
 INSERT INTO capture_resolutions(provider,external_id,intent_id,outcome,reason) VALUES(p_provider,p_event,i.id,'reconciliation_required',reason);
 RETURN 'reconciliation_required';
 END IF;
 SELECT * INTO m FROM payment_ledger_mapping WHERE provider=c.provider AND currency=c.currency FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'missing ledger mapping'; END IF;
 PERFORM settle_reservation(r.id,true);
 PERFORM post_journal(p_journal,c.currency,'capture:'||p_journal::text,jsonb_build_array(jsonb_build_object('accountId',m.clearing_account,'amountMinor',c.amount_minor::text),jsonb_build_object('accountId',m.customer_funds_account,'amountMinor',(-c.amount_minor)::text)));
 UPDATE payment_intents SET state='captured' WHERE id=i.id;
 UPDATE orders SET state='paid',version=version+1 WHERE id=oid;
 INSERT INTO capture_resolutions(provider,external_id,intent_id,outcome,reason,journal_id) VALUES(p_provider,p_event,i.id,'settled','matched',p_journal);
 INSERT INTO outbox(id,aggregate_id,event_type,payload) VALUES(p_outbox,oid,'order.paid',jsonb_build_object('orderId',oid));
 RETURN 'settled';
END $$;
REVOKE EXECUTE ON FUNCTION settle_capture(text,text,uuid,uuid) FROM PUBLIC;
COMMIT;
