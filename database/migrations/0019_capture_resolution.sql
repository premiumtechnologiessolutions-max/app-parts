BEGIN;
CREATE TABLE capture_resolutions(
 provider text NOT NULL,external_id text NOT NULL,
 intent_id uuid REFERENCES payment_intents(id),
 outcome text NOT NULL CHECK(outcome IN ('settled','reconciliation_required')),
 reason text NOT NULL,
 journal_id uuid UNIQUE REFERENCES journal_entries(id),
 resolved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(provider,external_id),
 FOREIGN KEY(provider,external_id) REFERENCES capture_inbox(provider,external_id),
 CHECK((outcome='settled')=(journal_id IS NOT NULL)),
 CHECK(outcome<>'settled' OR intent_id IS NOT NULL)
);
CREATE UNIQUE INDEX one_settled_capture_per_intent ON capture_resolutions(intent_id) WHERE outcome='settled';
CREATE TABLE payment_ledger_mapping(
 provider text NOT NULL,currency text NOT NULL,
 clearing_account uuid NOT NULL,customer_funds_account uuid NOT NULL,
 PRIMARY KEY(provider,currency),
 FOREIGN KEY(clearing_account,currency) REFERENCES ledger_accounts(id,currency),
 FOREIGN KEY(customer_funds_account,currency) REFERENCES ledger_accounts(id,currency),
 CHECK(clearing_account<>customer_funds_account)
);
COMMIT;
