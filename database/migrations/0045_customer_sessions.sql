BEGIN;
-- Opaque device sessions. Only the SHA-256 digest of the token is stored.
CREATE TABLE customer_sessions(
 token_hash bytea PRIMARY KEY CHECK(octet_length(token_hash)=32),
 account_id uuid NOT NULL REFERENCES accounts(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL CHECK(expires_at>created_at),
 revoked_at timestamptz
);
CREATE INDEX customer_sessions_account ON customer_sessions(account_id);

-- Single-use links that attach the current session's account to a supplier.
CREATE TABLE supplier_invites(
 token_hash bytea PRIMARY KEY CHECK(octet_length(token_hash)=32),
 organization_id uuid NOT NULL REFERENCES organizations(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL CHECK(expires_at>created_at),
 used_by uuid REFERENCES accounts(id),
 used_at timestamptz,
 CHECK((used_by IS NULL)=(used_at IS NULL))
);
CREATE FUNCTION redeem_supplier_invite(p_hash bytea,p_account uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE org uuid;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_account AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 UPDATE supplier_invites i SET used_by=p_account,used_at=now()
  FROM organizations o
  WHERE i.token_hash=p_hash AND i.used_at IS NULL AND i.expires_at>now() AND o.id=i.organization_id AND o.status='active'
  RETURNING i.organization_id INTO org;
 IF org IS NULL THEN RAISE EXCEPTION 'invite unavailable' USING ERRCODE='P0002'; END IF;
 INSERT INTO memberships(account_id,organization_id,role) VALUES(p_account,org,'supplier') ON CONFLICT DO NOTHING;
 RETURN org;
END $$;
REVOKE EXECUTE ON FUNCTION redeem_supplier_invite(bytea,uuid) FROM PUBLIC;
COMMIT;
