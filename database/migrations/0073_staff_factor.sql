BEGIN;
-- An operator assigns one authenticator to one grant. Renewal, revocation,
-- key rotation and enrolment replacement invalidate the old session.
-- The provisioning key stays outside this database.
CREATE TABLE staff_factors(
 account_id uuid PRIMARY KEY REFERENCES admins(account_id),
 granted_at timestamptz NOT NULL,
 enrollment uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 scope text NOT NULL CHECK(scope IN ('catalogue','network','orders','full')),
 last_step bigint NOT NULL DEFAULT -1,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 attempt_start timestamptz NOT NULL DEFAULT now(),
 session_hash bytea CHECK(octet_length(session_hash)=32),
 valid_until timestamptz
);
COMMIT;
