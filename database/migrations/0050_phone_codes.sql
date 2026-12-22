BEGIN;
-- A device proves once that it answers a mobile number, by typing a code sent to it.
-- No order ever waits for this: the supplier only sees whether it happened.
CREATE TABLE proved_phones(
 account_id uuid NOT NULL REFERENCES accounts(id),
 phone text NOT NULL CHECK(phone ~ '^\+961(3|70|71|76|78|79|81)[0-9]{6}$'),
 proved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,phone)
);
-- Only a digest is kept, and only for two days: long enough to count how often a number was written to.
CREATE TABLE phone_codes(
 id uuid PRIMARY KEY,
 account_id uuid NOT NULL REFERENCES accounts(id),
 phone text NOT NULL CHECK(phone ~ '^\+961(3|70|71|76|78|79|81)[0-9]{6}$'),
 code_hash bytea NOT NULL CHECK(octet_length(code_hash)=32),
 tries smallint NOT NULL DEFAULT 0 CHECK(tries BETWEEN 0 AND 5),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 closed_at timestamptz
);
CREATE INDEX phone_codes_phone ON phone_codes(phone,created_at DESC);
CREATE INDEX phone_codes_account ON phone_codes(account_id,created_at DESC);
CREATE INDEX phone_codes_age ON phone_codes(created_at);

-- Codes that can still be typed.
CREATE VIEW open_phone_codes AS
 SELECT * FROM phone_codes WHERE closed_at IS NULL AND expires_at>now() AND tries<5;

-- Records a new code for the number on one of the buyer's own orders and returns that number.
-- Tying it to an order means nobody can use the site to write to numbers at will.
CREATE FUNCTION ask_phone_code(p_id uuid,p_buyer uuid,p_order uuid,p_hash bytea) RETURNS text LANGUAGE plpgsql AS $$
DECLARE number text; step text;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT c.phone,o.state INTO number,step FROM cod_orders c JOIN orders o ON o.id=c.order_id WHERE o.id=p_order AND o.buyer_id=p_buyer;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF step<>'processing' THEN RAISE EXCEPTION 'order closed' USING ERRCODE='40001'; END IF;
 IF number !~ '^\+961(3|70|71|76|78|79|81)[0-9]{6}$' THEN RAISE EXCEPTION 'not a mobile number' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('phone-code:'||number,0));
 IF EXISTS(SELECT 1 FROM proved_phones WHERE account_id=p_buyer AND phone=number) THEN RAISE EXCEPTION 'already proved' USING ERRCODE='AP006'; END IF;
 IF EXISTS(SELECT 1 FROM phone_codes WHERE phone=number AND created_at>now()-interval '1 minute') THEN RAISE EXCEPTION 'too soon' USING ERRCODE='AP004'; END IF;
 IF (SELECT count(*) FROM phone_codes WHERE phone=number AND created_at>now()-interval '1 day')>=5
  OR (SELECT count(*) FROM phone_codes WHERE account_id=p_buyer AND created_at>now()-interval '1 day')>=8 THEN
  RAISE EXCEPTION 'too many codes' USING ERRCODE='AP005';
 END IF;
 DELETE FROM phone_codes WHERE created_at<now()-interval '2 days';
 -- The newest code is the only one that works.
 UPDATE phone_codes SET closed_at=now() WHERE account_id=p_buyer AND phone=number AND closed_at IS NULL;
 INSERT INTO phone_codes(id,account_id,phone,code_hash) VALUES(p_id,p_buyer,number,p_hash);
 RETURN number;
END $$;

-- 'proved', 'wrong', or 'gone' when there is no code left to match. A wrong answer is an answer, not an error:
-- raising one would roll the count of tries back.
CREATE FUNCTION prove_phone(p_buyer uuid,p_order uuid,p_hash bytea) RETURNS text LANGUAGE plpgsql AS $$
DECLARE number text; code phone_codes%ROWTYPE;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 SELECT c.phone INTO number FROM cod_orders c JOIN orders o ON o.id=c.order_id WHERE o.id=p_order AND o.buyer_id=p_buyer;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF EXISTS(SELECT 1 FROM proved_phones WHERE account_id=p_buyer AND phone=number) THEN RETURN 'proved'; END IF;
 SELECT * INTO code FROM phone_codes WHERE id=(SELECT id FROM open_phone_codes WHERE account_id=p_buyer AND phone=number ORDER BY created_at DESC LIMIT 1) FOR UPDATE;
 IF NOT FOUND THEN RETURN 'gone'; END IF;
 IF code.code_hash=p_hash THEN
  UPDATE phone_codes SET closed_at=now() WHERE id=code.id;
  INSERT INTO proved_phones(account_id,phone) VALUES(p_buyer,number);
  RETURN 'proved';
 END IF;
 UPDATE phone_codes SET tries=tries+1 WHERE id=code.id;
 RETURN CASE WHEN code.tries=4 THEN 'gone' ELSE 'wrong' END;
END $$;

-- A code cannot reach a mistyped number, and neither can the supplier. The buyer corrects it until the part is sent.
CREATE FUNCTION change_cod_phone(p_buyer uuid,p_order uuid,p_version bigint,p_phone text) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v orders%ROWTYPE; c cod_orders%ROWTYPE;
BEGIN
 PERFORM 1 FROM accounts WHERE id=p_buyer AND status='active' FOR NO KEY UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'access denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('cod-phone:'||p_phone,0));
 SELECT * INTO v FROM orders WHERE id=p_order AND buyer_id=p_buyer FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 SELECT * INTO c FROM cod_orders WHERE order_id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'not found' USING ERRCODE='P0002'; END IF;
 IF c.phone=p_phone THEN RETURN v.version; END IF;
 IF v.state<>'processing' OR p_version IS NULL OR v.version<>p_version THEN RAISE EXCEPTION 'stale order' USING ERRCODE='40001'; END IF;
 IF c.confirmed_at IS NULL AND (SELECT count(*) FROM cod_orders x JOIN orders o ON o.id=x.order_id WHERE x.phone=p_phone AND o.state='processing' AND x.confirmed_at IS NULL)>=5 THEN
  RAISE EXCEPTION 'too many unconfirmed orders' USING ERRCODE='54000';
 END IF;
 UPDATE cod_orders SET phone=p_phone WHERE order_id=p_order;
 UPDATE orders SET version=version+1 WHERE id=p_order;
 RETURN v.version+1;
END $$;
REVOKE EXECUTE ON FUNCTION ask_phone_code(uuid,uuid,uuid,bytea) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION prove_phone(uuid,uuid,bytea) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION change_cod_phone(uuid,uuid,bigint,text) FROM PUBLIC;
COMMIT;
