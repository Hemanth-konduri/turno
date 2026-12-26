-- =====================================================================
-- App authentication credentials & OTP challenges (keeps schema.sql intact)
-- =====================================================================

CREATE TABLE IF NOT EXISTS user_credentials (
    user_id       uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    password_hash text NOT NULL,
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS otp_challenges (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    phone       text NOT NULL,
    purpose     text NOT NULL CHECK (purpose IN ('login','queue_recovery')),
    code_hash   bytea NOT NULL,
    expires_at  timestamptz NOT NULL,
    consumed_at timestamptz,
    attempts    smallint NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS otp_challenges_phone_idx ON otp_challenges (phone, purpose, created_at DESC);

-- Helper to clone system role templates into a newly created business
CREATE OR REPLACE FUNCTION app.clone_system_roles_for_business(p_business_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    v_sys_role RECORD;
    v_new_role_id uuid;
BEGIN
    FOR v_sys_role IN
        SELECT id, code, name FROM roles WHERE business_id IS NULL AND is_system = true
    LOOP
        INSERT INTO roles (business_id, code, name, is_system)
        VALUES (p_business_id, v_sys_role.code, v_sys_role.name, true)
        ON CONFLICT DO NOTHING
        RETURNING id INTO v_new_role_id;

        IF v_new_role_id IS NOT NULL THEN
            INSERT INTO role_permissions (role_id, permission_code)
            SELECT v_new_role_id, rp.permission_code
            FROM role_permissions rp
            WHERE rp.role_id = v_sys_role.id
            ON CONFLICT DO NOTHING;
        END IF;
    END LOOP;
END $$;
