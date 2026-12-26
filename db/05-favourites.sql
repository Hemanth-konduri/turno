BEGIN;
CREATE TABLE IF NOT EXISTS customer_favourites (
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id,business_id)
);
ALTER TABLE customer_favourites ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_policies WHERE schemaname=current_schema() AND tablename='customer_favourites' AND policyname='own_favourites') THEN
   CREATE POLICY own_favourites ON customer_favourites USING (user_id=app.current_user_id()) WITH CHECK (user_id=app.current_user_id());
 END IF;
END $$;
REVOKE ALL ON customer_favourites FROM PUBLIC;
DO $$ DECLARE role_name text; BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
 IF EXISTS (SELECT FROM pg_roles WHERE rolname=role_name) THEN
 EXECUTE format('REVOKE ALL ON customer_favourites FROM %I',role_name);
 END IF;
 END LOOP;
END $$;
COMMIT;
