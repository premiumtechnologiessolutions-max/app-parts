BEGIN;
CREATE TABLE accounts(id uuid PRIMARY KEY, status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','closed')), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE organizations(id uuid PRIMARY KEY,name text NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','suspended')));
CREATE TABLE memberships(account_id uuid REFERENCES accounts(id),organization_id uuid REFERENCES organizations(id),role text CHECK(role IN ('supplier','mechanic','tow','dispatcher','finance','support','org_admin')),PRIMARY KEY(account_id,organization_id,role));
CREATE TABLE vehicles(id uuid PRIMARY KEY,owner_id uuid NOT NULL REFERENCES accounts(id),variant_id uuid NOT NULL REFERENCES vehicle_variants(id),nickname text,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX vehicles_owner ON vehicles(owner_id);
COMMIT;
