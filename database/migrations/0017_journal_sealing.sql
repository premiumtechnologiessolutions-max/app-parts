BEGIN;
ALTER TABLE journal_entries ADD COLUMN sealed boolean NOT NULL DEFAULT false;
DROP TRIGGER immutable_entries ON journal_entries;
UPDATE journal_entries SET sealed=true;
CREATE FUNCTION guard_journal_entry() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NOT OLD.sealed AND NEW.sealed AND ROW(NEW.id,NEW.currency,NEW.reference,NEW.created_at) IS NOT DISTINCT FROM ROW(OLD.id,OLD.currency,OLD.reference,OLD.created_at) THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'journal entry immutable';
END $$;
CREATE TRIGGER immutable_entries BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION guard_journal_entry();
CREATE FUNCTION guard_journal_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE closed boolean;
BEGIN
 SELECT sealed INTO closed FROM journal_entries WHERE id=NEW.entry_id FOR UPDATE;
 IF NOT FOUND OR closed THEN RAISE EXCEPTION 'journal closed'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER journal_line_open BEFORE INSERT ON journal_lines FOR EACH ROW EXECUTE FUNCTION guard_journal_line_insert();
CREATE FUNCTION require_journal_sealed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM journal_entries WHERE id=NEW.id AND sealed) THEN RAISE EXCEPTION 'journal not sealed'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER journal_sealed_at_commit AFTER INSERT ON journal_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_journal_sealed();
CREATE FUNCTION post_journal(p_id uuid,p_currency text,p_reference text,p_lines jsonb) RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
 IF p_lines IS NULL OR jsonb_typeof(p_lines)<>'array' THEN RAISE EXCEPTION 'invalid lines'; END IF;
 IF jsonb_array_length(p_lines)<2 OR jsonb_array_length(p_lines)>100 THEN RAISE EXCEPTION 'invalid line count'; END IF;
 INSERT INTO journal_entries(id,currency,reference) VALUES(p_id,p_currency,p_reference);
 INSERT INTO journal_lines(entry_id,currency,account_id,line_no,amount_minor)
 SELECT p_id,p_currency,(x.value->>'accountId')::uuid,x.ordinality::integer,(x.value->>'amountMinor')::bigint FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS x(value,ordinality);
 IF (SELECT sum(amount_minor) FROM journal_lines WHERE entry_id=p_id)<>0 THEN RAISE EXCEPTION 'unbalanced journal'; END IF;
 UPDATE journal_entries SET sealed=true WHERE id=p_id;
 RETURN p_id;
END $$;
REVOKE EXECUTE ON FUNCTION post_journal(uuid,text,text,jsonb) FROM PUBLIC;
COMMIT;
