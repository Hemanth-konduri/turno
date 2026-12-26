BEGIN;
CREATE TABLE IF NOT EXISTS portal_sessions (
 digest bytea PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 scope text NOT NULL CHECK(scope IN ('customer','business','admin')),
 business_id uuid REFERENCES businesses ON DELETE CASCADE, origin text NOT NULL,
 verified_contact boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 CHECK ((scope='business') = (business_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS portal_passkeys (
 id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 origin text NOT NULL, public_key bytea NOT NULL, counter bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS portal_challenges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), challenge text NOT NULL,
 purpose text NOT NULL, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 business_id uuid REFERENCES businesses ON DELETE CASCADE, origin text NOT NULL,
 invite_hash bytea, expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes'
);
ALTER TABLE portal_challenges ADD COLUMN IF NOT EXISTS authorizing_session bytea;
CREATE TABLE IF NOT EXISTS owner_activations (
 business_id uuid PRIMARY KEY REFERENCES businesses ON DELETE CASCADE,
 digest bytea UNIQUE NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS portal_rate_limits (
 bucket bytea PRIMARY KEY, attempts integer NOT NULL, expires_at timestamptz NOT NULL
);
ALTER TABLE verification_documents ADD COLUMN IF NOT EXISTS document_pdf bytea;
UPDATE business_members m SET status='invited', joined_at=NULL FROM businesses b
 WHERE b.id=m.business_id AND b.status IN ('pending_review','draft','rejected')
 AND m.user_id=b.owner_user_id AND m.status='active';
CREATE OR REPLACE FUNCTION app.is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT current_setting('app.scope',true)='admin' AND EXISTS
 (SELECT 1 FROM platform_admins WHERE user_id=app.current_user_id() AND role='super_admin')
$$;
CREATE OR REPLACE FUNCTION app.my_business_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(array_agg(b.id),'{}') FROM business_members m JOIN businesses b ON b.id=m.business_id
 WHERE current_setting('app.scope',true)='business' AND b.id::text=current_setting('app.business_id',true)
 AND m.user_id=app.current_user_id() AND m.status='active' AND b.status='approved' AND b.deleted_at IS NULL
$$;
CREATE OR REPLACE FUNCTION app.has_permission(p_business uuid,p_branch uuid,p_perm text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT app.is_platform_admin() OR (p_business=ANY(app.my_business_ids()) AND EXISTS (
 SELECT 1 FROM business_members m JOIN member_roles mr ON mr.member_id=m.id AND mr.business_id=m.business_id
 JOIN role_permissions rp ON rp.role_id=mr.role_id WHERE m.user_id=app.current_user_id() AND m.business_id=p_business
 AND rp.permission_code=p_perm AND (p_branch IS NULL OR mr.branch_id IS NULL OR mr.branch_id=p_branch)))
$$;
-- Deny direct Data API access. Only the trusted server database role manages these records.
ALTER TABLE portal_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_passkeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE owner_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_challenges ENABLE ROW LEVEL SECURITY;
-- The web client uses the server gateway. Supabase browser roles cannot grant
-- roles, mutate approvals, read password hashes or retrieve verification files.
DO $$
DECLARE browser_role text;
BEGIN
  FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=browser_role) THEN
      EXECUTE format('REVOKE ALL ON platform_admins,user_credentials,otp_challenges,users,businesses,business_domains,business_members,member_roles,roles,role_permissions,staff_invitations,verification_documents,portal_passkeys,portal_challenges,portal_sessions,owner_activations,portal_rate_limits FROM %I',browser_role);
    END IF;
  END LOOP;
END $$;
COMMIT;

ALTER TABLE businesses ADD COLUMN IF NOT EXISTS application_mobile_verified_at timestamptz;
ALTER TABLE verification_documents ADD COLUMN IF NOT EXISTS rejection_reason text;
ALTER TABLE verification_documents ADD COLUMN IF NOT EXISTS expires_on date;
