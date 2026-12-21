BEGIN;
CREATE TABLE roadside_quotes(
 id uuid PRIMARY KEY, assessment_id uuid NOT NULL REFERENCES roadside_assessments(id),
 currency text NOT NULL CHECK(currency IN ('USD','LBP')),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','offered','approved','declined','expired','superseded')),
 created_by uuid NOT NULL REFERENCES accounts(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 CHECK(expires_at>created_at)
);
CREATE TABLE roadside_quote_lines(
 quote_id uuid NOT NULL REFERENCES roadside_quotes(id),
 line_no integer NOT NULL CHECK(line_no BETWEEN 1 AND 50),
 kind text NOT NULL CHECK(kind IN ('part','labor','travel','diagnostic')),
 description text NOT NULL CHECK(length(trim(description)) BETWEEN 1 AND 500),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 100),
 unit_minor bigint NOT NULL CHECK(unit_minor>=0),
 PRIMARY KEY(quote_id,line_no)
);
CREATE VIEW roadside_quote_totals AS SELECT q.id,q.currency,COALESCE(sum(l.quantity::numeric*l.unit_minor::numeric),0) AS total_minor FROM roadside_quotes q LEFT JOIN roadside_quote_lines l ON l.quote_id=q.id GROUP BY q.id,q.currency;
COMMIT;
