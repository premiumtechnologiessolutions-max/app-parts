BEGIN;
CREATE TABLE roadside_requests(
 id uuid PRIMARY KEY, customer_id uuid NOT NULL REFERENCES accounts(id),
 vehicle_id uuid REFERENCES vehicles(id),
 category text NOT NULL CHECK(category IN ('breakdown','battery','tire','lockout','tow','other')),
 description text NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 2000),
 latitude numeric(9,6) NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude numeric(9,6) NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 location_consent_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'requested' CHECK(state IN ('requested','assigned','en_route','arrived','completed','cancelled')),
 version integer NOT NULL DEFAULT 0 CHECK(version>=0),
 created_at timestamptz NOT NULL DEFAULT now(),
 request_key uuid NOT NULL, UNIQUE(customer_id,request_key)
);
CREATE INDEX roadside_customer_idx ON roadside_requests(customer_id,created_at DESC);
CREATE INDEX roadside_queue_idx ON roadside_requests(created_at,id) WHERE state='requested';
COMMIT;
