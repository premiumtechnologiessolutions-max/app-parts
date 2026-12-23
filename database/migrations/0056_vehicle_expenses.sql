BEGIN;
-- Additional outlays only. Existing book costs remain in maintenance_records in USD cents.
CREATE TABLE vehicle_expenses (
 vehicle_id uuid NOT NULL REFERENCES vehicles(id),
 id uuid NOT NULL,
 paid_on date NOT NULL,
 category text NOT NULL CHECK (category IN ('fuel','parking','fees','insurance','parts','maintenance','repair','wash','tyres','other')),
 currency text NOT NULL CHECK (currency IN ('USD','LBP')),
 amount bigint NOT NULL CHECK (amount BETWEEN 1 AND 999999999999),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (vehicle_id,id)
);
COMMENT ON COLUMN vehicle_expenses.amount IS 'USD cents or whole LBP. No conversion.';
CREATE INDEX vehicle_expenses_by_day ON vehicle_expenses(vehicle_id,paid_on DESC,id DESC);
COMMIT;
