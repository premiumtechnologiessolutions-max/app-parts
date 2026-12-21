BEGIN;
CREATE TABLE orders(id uuid PRIMARY KEY,buyer_id uuid NOT NULL REFERENCES accounts(id),currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),state text NOT NULL DEFAULT 'pending_payment' CHECK(state IN ('pending_payment','paid','processing','shipped','delivered','return_requested','refund_pending','refunded','cancelled')),version bigint NOT NULL DEFAULT 0 CHECK(version>=0),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE order_lines(order_id uuid NOT NULL REFERENCES orders(id),line_no integer NOT NULL CHECK(line_no>0),reservation_id uuid NOT NULL UNIQUE REFERENCES inventory_reservations(id),quantity bigint NOT NULL CHECK(quantity>0),unit_minor bigint NOT NULL CHECK(unit_minor>=0),PRIMARY KEY(order_id,line_no));
CREATE TABLE outbox(id uuid PRIMARY KEY,aggregate_id uuid NOT NULL,event_type text NOT NULL,payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),created_at timestamptz NOT NULL DEFAULT now(),published_at timestamptz);
CREATE INDEX outbox_pending ON outbox(created_at,id) WHERE published_at IS NULL;
CREATE TABLE processed_events(consumer text NOT NULL,event_id uuid NOT NULL,processed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(consumer,event_id));
COMMIT;
