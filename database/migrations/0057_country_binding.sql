BEGIN;
-- One deployment and one transactional database per ISO market. No request-level tenant switch.
CREATE TABLE installation_market (
 single boolean PRIMARY KEY DEFAULT true CHECK(single),
 code text UNIQUE NOT NULL CHECK(code ~ '^[A-Z]{2}$')
);
INSERT INTO installation_market(code) VALUES(coalesce(nullif(current_setting('parts.market',true),''),'LB'));
ALTER TABLE vehicle_variants ADD CONSTRAINT vehicle_installation FOREIGN KEY (market) REFERENCES installation_market(code);
ALTER TABLE insurer_scores ADD CONSTRAINT insurer_installation FOREIGN KEY (market) REFERENCES installation_market(code);
CREATE FUNCTION deny_country_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'country binding is immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER keep_country BEFORE UPDATE OR DELETE OR TRUNCATE ON installation_market FOR EACH STATEMENT EXECUTE FUNCTION deny_country_change();
COMMIT;
