BEGIN;
CREATE TABLE roadside_provider_profiles(
 organization_id uuid PRIMARY KEY REFERENCES organizations(id),
 verification_state text NOT NULL DEFAULT 'pending' CHECK(verification_state IN ('pending','verified','suspended')),
 accepting_requests boolean NOT NULL DEFAULT false,
 coverage_latitude numeric(9,6) NOT NULL CHECK(coverage_latitude BETWEEN -90 AND 90),
 coverage_longitude numeric(9,6) NOT NULL CHECK(coverage_longitude BETWEEN -180 AND 180),
 radius_km integer NOT NULL CHECK(radius_km BETWEEN 1 AND 200),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE roadside_provider_capabilities(
 organization_id uuid NOT NULL REFERENCES roadside_provider_profiles(organization_id),
 category text NOT NULL CHECK(category IN ('breakdown','battery','tire','lockout','tow','other')),
 PRIMARY KEY(organization_id,category)
);
CREATE TABLE roadside_assignments(
 id uuid PRIMARY KEY,request_id uuid NOT NULL REFERENCES roadside_requests(id),
 organization_id uuid NOT NULL REFERENCES roadside_provider_profiles(organization_id),
 technician_id uuid NOT NULL REFERENCES accounts(id),
 assigned_at timestamptz NOT NULL DEFAULT now(),
 ended_at timestamptz,
 CHECK(ended_at IS NULL OR ended_at>=assigned_at)
);
CREATE UNIQUE INDEX roadside_one_active_assignment ON roadside_assignments(request_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX roadside_one_active_technician ON roadside_assignments(technician_id) WHERE ended_at IS NULL;
COMMIT;
