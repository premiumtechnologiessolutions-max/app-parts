BEGIN;
CREATE TABLE maintenance_records(
 id uuid PRIMARY KEY,vehicle_id uuid NOT NULL REFERENCES vehicles(id),
 performed_at timestamptz NOT NULL, category text NOT NULL CHECK(length(trim(category)) BETWEEN 1 AND 80),
 description text NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 2000),
 odometer_km integer CHECK(odometer_km>=0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX maintenance_vehicle_date ON maintenance_records(vehicle_id,performed_at DESC,id DESC);
COMMIT;
