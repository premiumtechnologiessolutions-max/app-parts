BEGIN;
CREATE TABLE ledger_accounts(id uuid PRIMARY KEY,currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),name text NOT NULL,UNIQUE(id,currency));
CREATE TABLE journal_entries(id uuid PRIMARY KEY,currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),reference text NOT NULL UNIQUE,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(id,currency));
CREATE TABLE journal_lines(entry_id uuid NOT NULL,currency text NOT NULL,account_id uuid NOT NULL,line_no integer NOT NULL CHECK(line_no>0),amount_minor bigint NOT NULL CHECK(amount_minor<>0),PRIMARY KEY(entry_id,line_no),FOREIGN KEY(entry_id,currency) REFERENCES journal_entries(id,currency),FOREIGN KEY(account_id,currency) REFERENCES ledger_accounts(id,currency));
CREATE FUNCTION check_journal_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE eid uuid; n bigint; total numeric;
BEGIN
 IF TG_TABLE_NAME='journal_entries' THEN eid:=NEW.id; ELSE eid:=NEW.entry_id; END IF;
 SELECT count(*),coalesce(sum(amount_minor),0) INTO n,total FROM journal_lines WHERE entry_id=eid;
 IF n<2 OR total<>0 THEN RAISE EXCEPTION 'unbalanced journal'; END IF;
 RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER journal_entry_balance AFTER INSERT ON journal_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_journal_balance();
CREATE CONSTRAINT TRIGGER journal_line_balance AFTER INSERT ON journal_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_journal_balance();
CREATE FUNCTION reject_journal_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'journal is append-only'; END; $$;
CREATE TRIGGER immutable_entries BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION reject_journal_mutation();
CREATE TRIGGER immutable_lines BEFORE UPDATE OR DELETE ON journal_lines FOR EACH ROW EXECUTE FUNCTION reject_journal_mutation();
CREATE TABLE payment_events(provider text NOT NULL,external_id text NOT NULL,payload_digest text NOT NULL,received_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(provider,external_id));
COMMIT;
