BEGIN;
CREATE TABLE identity_subjects (
 issuer text NOT NULL CHECK(length(issuer)>0),
 subject text NOT NULL CHECK(length(subject)>0),
 account_id uuid NOT NULL REFERENCES accounts(id),
 PRIMARY KEY(issuer,subject)
);
COMMIT;
