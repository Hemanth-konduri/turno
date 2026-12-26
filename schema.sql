-- =====================================================================
-- Multi-Service Appointment, Queue & Membership Platform
-- PostgreSQL 15+ schema (tested on PostgreSQL 16)
--
-- Conventions
--   * Every tenant-owned row carries business_id (and branch_id where relevant).
--   * Parent tables expose UNIQUE (id, business_id) so children use COMPOSITE
--     foreign keys: a row can never reference a parent from another tenant.
--   * Money is stored as integer minor units (paise) + ISO currency code.
--   * All timestamps are timestamptz (UTC); branches carry an IANA timezone.
--   * Status columns are text + CHECK (easier to evolve than ENUM types).
--   * Server-side authorization is primary; RLS (section 16) is defence in depth.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- exclusion constraints on uuid + range
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;      -- fuzzy search on names

CREATE SCHEMA IF NOT EXISTS app;             -- helper functions

-- ---------------------------------------------------------------------
-- 1. IDENTITY (platform-wide customer & staff identity)
-- ---------------------------------------------------------------------
-- users.id should equal the auth provider's user id (e.g. Supabase auth.users.id)
CREATE TABLE users (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email              citext UNIQUE,
    phone              text UNIQUE,                       -- E.164
    full_name          text NOT NULL,
    avatar_url         text,
    preferred_language text NOT NULL DEFAULT 'en',
    status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
    email_verified_at  timestamptz,
    phone_verified_at  timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    deleted_at         timestamptz,
    CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

CREATE TABLE platform_admins (
    user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    role       text NOT NULL CHECK (role IN ('super_admin','support','finance')),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Family members a customer can book for (where the business permits)
CREATE TABLE customer_dependents (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name     text NOT NULL,
    relationship  text,
    date_of_birth date,
    gender        text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON customer_dependents (user_id);

-- ---------------------------------------------------------------------
-- 2. PLATFORM CONFIG: categories, SaaS plans
-- ---------------------------------------------------------------------
CREATE TABLE business_categories (
    code        text PRIMARY KEY,                         -- 'hospital','salon','gym'
    name        text NOT NULL,
    description text,
    default_config jsonb NOT NULL DEFAULT '{}',           -- default workflow flags per vertical
    is_active   boolean NOT NULL DEFAULT true,
    sort_order  int NOT NULL DEFAULT 0
);

CREATE TABLE platform_plans (
    code              text PRIMARY KEY,                   -- 'free','starter','professional','enterprise'
    name              text NOT NULL,
    price_minor       bigint NOT NULL DEFAULT 0,
    currency          char(3) NOT NULL DEFAULT 'INR',
    billing_interval  text NOT NULL DEFAULT 'month' CHECK (billing_interval IN ('month','year')),
    limits            jsonb NOT NULL DEFAULT '{}',        -- {"branches":1,"providers":3,"bookings_per_month":200}
    features          jsonb NOT NULL DEFAULT '{}',        -- {"custom_domain":false,"whatsapp":false}
    commission_bps    int NOT NULL DEFAULT 0,             -- marketplace commission in basis points
    is_active         boolean NOT NULL DEFAULT true
);

CREATE TABLE platform_settings (
    key        text PRIMARY KEY,
    value      jsonb NOT NULL,
    updated_by uuid REFERENCES users(id),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 3. TENANTS: businesses, domains, branches
-- ---------------------------------------------------------------------
CREATE TABLE businesses (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category_code   text NOT NULL REFERENCES business_categories(code),
    slug            citext NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
    name            text NOT NULL,
    legal_name      text,
    tagline         text,
    description     text,
    logo_url        text,
    cover_url       text,
    brand           jsonb NOT NULL DEFAULT '{}',          -- colours, sections, staff visibility
    contact_email   citext,
    contact_phone   text,
    website_url     text,
    status          text NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','pending_review','approved','rejected','suspended')),
    status_reason   text,
    approved_at     timestamptz,
    approved_by     uuid REFERENCES users(id),
    owner_user_id   uuid NOT NULL REFERENCES users(id),
    settings        jsonb NOT NULL DEFAULT '{}',          -- booking/queue/cancellation policy defaults
    rating_avg      numeric(3,2) NOT NULL DEFAULT 0,
    rating_count    int NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    deleted_at      timestamptz
);
CREATE INDEX ON businesses (category_code, status);
CREATE INDEX businesses_name_trgm ON businesses USING gin (name gin_trgm_ops);

-- Host-based tenant resolution: apollo.mydomain.com or www.apollo-example.com
CREATE TABLE business_domains (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id         uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    host                citext NOT NULL UNIQUE,
    kind                text NOT NULL CHECK (kind IN ('platform_subdomain','custom')),
    is_primary          boolean NOT NULL DEFAULT false,
    verification_token  text,
    verified_at         timestamptz,
    ssl_status          text NOT NULL DEFAULT 'pending' CHECK (ssl_status IN ('pending','active','failed')),
    created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON business_domains (business_id);
CREATE UNIQUE INDEX one_primary_domain ON business_domains (business_id) WHERE is_primary;

CREATE TABLE business_branches (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id     uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    name            text NOT NULL,
    slug            citext NOT NULL,
    address_line1   text NOT NULL,
    address_line2   text,
    city            text NOT NULL,
    state           text,
    postal_code     text,
    country_code    char(2) NOT NULL DEFAULT 'IN',
    latitude        numeric(9,6),
    longitude       numeric(9,6),
    timezone        text NOT NULL DEFAULT 'Asia/Kolkata',
    phone           text,
    operating_hours jsonb NOT NULL DEFAULT '{}',          -- {"mon":[["09:00","18:00"]], ...}
    status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    UNIQUE (business_id, slug)
);
CREATE INDEX ON business_branches (city);
CREATE INDEX ON business_branches (latitude, longitude);   -- swap for PostGIS geography when needed

CREATE TABLE verification_documents (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id  uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    doc_type     text NOT NULL,                           -- 'registration','license','gst','id_proof'
    storage_path text NOT NULL,
    status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
    reviewed_by  uuid REFERENCES users(id),
    reviewed_at  timestamptz,
    notes        text,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON verification_documents (business_id);

CREATE TABLE business_subscriptions (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id              uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    plan_code                text NOT NULL REFERENCES platform_plans(code),
    status                   text NOT NULL CHECK (status IN ('trialing','active','past_due','cancelled','expired')),
    current_period_start     timestamptz,
    current_period_end       timestamptz,
    cancel_at_period_end     boolean NOT NULL DEFAULT false,
    provider_subscription_id text,
    limits_override          jsonb NOT NULL DEFAULT '{}',
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_live_subscription ON business_subscriptions (business_id)
    WHERE status IN ('trialing','active','past_due');

-- Per-business counters (invoice numbers, receipt numbers, ...)
CREATE TABLE business_counters (
    business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    name        text NOT NULL,
    value       bigint NOT NULL DEFAULT 0,
    PRIMARY KEY (business_id, name)
);

-- ---------------------------------------------------------------------
-- 4. RBAC (business-scoped roles, optional branch scoping)
-- ---------------------------------------------------------------------
CREATE TABLE permissions (
    code        text PRIMARY KEY,                         -- 'queue.manage'
    description text NOT NULL
);

-- business_id NULL = system template role (cloned into each business at onboarding)
CREATE TABLE roles (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid REFERENCES businesses(id) ON DELETE CASCADE,
    code        text NOT NULL,
    name        text NOT NULL,
    is_system   boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX roles_unique_code ON roles (coalesce(business_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

CREATE TABLE role_permissions (
    role_id         uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_code text NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_code)
);

-- A user's membership in a business (a user may belong to many businesses)
CREATE TABLE business_members (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status      text NOT NULL DEFAULT 'active' CHECK (status IN ('invited','active','suspended','removed')),
    job_title   text,
    joined_at   timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    UNIQUE (business_id, user_id)
);
CREATE INDEX ON business_members (user_id) WHERE status = 'active';

-- Role assignment; branch_id NULL = applies to all branches of the business
CREATE TABLE member_roles (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL,
    member_id   uuid NOT NULL,
    role_id     uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    branch_id   uuid,
    created_at  timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (member_id, business_id) REFERENCES business_members(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (branch_id, business_id) REFERENCES business_branches(id, business_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX member_roles_unique ON member_roles
    (member_id, role_id, coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX ON member_roles (business_id, member_id);

CREATE TABLE staff_invitations (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    email       citext,
    phone       text,
    role_id     uuid NOT NULL REFERENCES roles(id),
    branch_id   uuid,
    token_hash  bytea NOT NULL UNIQUE,                    -- store hash only, never the raw token
    invited_by  uuid NOT NULL REFERENCES users(id),
    expires_at  timestamptz NOT NULL,
    accepted_at timestamptz,
    revoked_at  timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (branch_id, business_id) REFERENCES business_branches(id, business_id) ON DELETE CASCADE,
    CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

-- ---------------------------------------------------------------------
-- 5. WORKFORCE & CATALOGUE
-- ---------------------------------------------------------------------
CREATE TABLE departments (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL,
    branch_id   uuid NOT NULL,
    name        text NOT NULL,                            -- 'Cardiology', 'Hair', ...
    description text,
    is_active   boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    UNIQUE (branch_id, name),
    FOREIGN KEY (branch_id, business_id) REFERENCES business_branches(id, business_id) ON DELETE CASCADE
);

-- Doctor / stylist / trainer. member_id links to a login when the provider has one.
CREATE TABLE provider_profiles (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id            uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    member_id              uuid,
    display_name           text NOT NULL,
    provider_type          text NOT NULL CHECK (provider_type IN ('doctor','stylist','beautician','trainer','other')),
    specialization         text,
    qualifications         text[] NOT NULL DEFAULT '{}',
    experience_years       smallint,
    bio                    text,
    photo_url              text,
    consultation_fee_minor bigint,
    is_bookable            boolean NOT NULL DEFAULT true,
    is_public              boolean NOT NULL DEFAULT true,
    status                 text NOT NULL DEFAULT 'active' CHECK (status IN ('active','on_leave','inactive')),
    rating_avg             numeric(3,2) NOT NULL DEFAULT 0,
    rating_count           int NOT NULL DEFAULT 0,
    created_at             timestamptz NOT NULL DEFAULT now(),
    updated_at             timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    FOREIGN KEY (member_id, business_id) REFERENCES business_members(id, business_id) ON DELETE SET NULL (member_id)
);
CREATE INDEX ON provider_profiles (business_id, provider_type);
CREATE INDEX provider_spec_trgm ON provider_profiles USING gin (specialization gin_trgm_ops);

CREATE TABLE provider_branches (
    provider_id   uuid NOT NULL,
    branch_id     uuid NOT NULL,
    business_id   uuid NOT NULL,
    department_id uuid,
    PRIMARY KEY (provider_id, branch_id),
    FOREIGN KEY (provider_id, business_id)   REFERENCES provider_profiles(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (branch_id, business_id)     REFERENCES business_branches(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (department_id, business_id) REFERENCES departments(id, business_id) ON DELETE SET NULL (department_id)
);

CREATE TABLE service_categories (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    name        text NOT NULL,
    sort_order  int NOT NULL DEFAULT 0,
    UNIQUE (business_id, name),
    UNIQUE (id, business_id)
);

-- Consultation types, salon services, PT sessions, classes
CREATE TABLE services (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id           uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    category_id           uuid,
    kind                  text NOT NULL CHECK (kind IN ('consultation','salon_service','pt_session','class','other')),
    name                  text NOT NULL,
    description           text,
    duration_minutes      int NOT NULL CHECK (duration_minutes > 0),
    buffer_before_minutes int NOT NULL DEFAULT 0 CHECK (buffer_before_minutes >= 0),
    buffer_after_minutes  int NOT NULL DEFAULT 0 CHECK (buffer_after_minutes >= 0),
    price_minor           bigint NOT NULL DEFAULT 0 CHECK (price_minor >= 0),
    currency              char(3) NOT NULL DEFAULT 'INR',
    max_participants      int NOT NULL DEFAULT 1 CHECK (max_participants >= 1),
    requires_online_payment boolean NOT NULL DEFAULT false,
    allow_pay_at_location boolean NOT NULL DEFAULT true,
    is_active             boolean NOT NULL DEFAULT true,
    sort_order            int NOT NULL DEFAULT 0,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    FOREIGN KEY (category_id, business_id) REFERENCES service_categories(id, business_id) ON DELETE SET NULL (category_id)
);
CREATE INDEX ON services (business_id, kind) WHERE is_active;

CREATE TABLE service_branches (
    service_id          uuid NOT NULL,
    branch_id           uuid NOT NULL,
    business_id         uuid NOT NULL,
    price_override_minor bigint,
    PRIMARY KEY (service_id, branch_id),
    FOREIGN KEY (service_id, business_id) REFERENCES services(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (branch_id, business_id)  REFERENCES business_branches(id, business_id) ON DELETE CASCADE
);

-- Which provider can perform which service (salon skills; doctor consultation types)
CREATE TABLE provider_services (
    provider_id               uuid NOT NULL,
    service_id                uuid NOT NULL,
    business_id               uuid NOT NULL,
    price_override_minor      bigint,
    duration_override_minutes int CHECK (duration_override_minutes > 0),
    PRIMARY KEY (provider_id, service_id),
    FOREIGN KEY (provider_id, business_id) REFERENCES provider_profiles(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (service_id, business_id)  REFERENCES services(id, business_id) ON DELETE CASCADE
);

-- Gym sections (strength, cardio, yoga, pool)
CREATE TABLE facilities (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL,
    branch_id   uuid NOT NULL,
    name        text NOT NULL,
    kind        text,
    capacity    int,
    is_active   boolean NOT NULL DEFAULT true,
    UNIQUE (id, business_id),
    UNIQUE (branch_id, name),
    FOREIGN KEY (branch_id, business_id) REFERENCES business_branches(id, business_id) ON DELETE CASCADE
);

-- Bookable rooms / chairs / equipment
CREATE TABLE resources (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id   uuid NOT NULL,
    branch_id     uuid NOT NULL,
    name          text NOT NULL,
    resource_type text NOT NULL CHECK (resource_type IN ('room','chair','equipment','other')),
    is_active     boolean NOT NULL DEFAULT true,
    UNIQUE (id, business_id),
    FOREIGN KEY (branch_id, business_id) REFERENCES business_branches(id, business_id) ON DELETE CASCADE
);

-- Configurable intake forms per category / service (answers are stored as jsonb on the record)
CREATE TABLE form_definitions (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id   uuid REFERENCES businesses(id) ON DELETE CASCADE,   -- NULL = platform default
    category_code text REFERENCES business_categories(code),
    applies_to    text NOT NULL CHECK (applies_to IN ('appointment','queue','membership')),
    service_id    uuid,
    version       int NOT NULL DEFAULT 1,
    schema        jsonb NOT NULL,                                     -- JSON-schema style field list
    is_active     boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 6. BUSINESS CUSTOMERS (CRM record; works for guests with only a phone)
-- ---------------------------------------------------------------------
CREATE TABLE business_customers (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    user_id           uuid REFERENCES users(id) ON DELETE SET NULL,   -- NULL for walk-in guests
    full_name         text NOT NULL,
    phone             text,
    email             citext,
    date_of_birth     date,
    gender            text,
    notes             text,
    tags              text[] NOT NULL DEFAULT '{}',
    marketing_consent boolean NOT NULL DEFAULT false,
    first_seen_at     timestamptz NOT NULL DEFAULT now(),
    last_seen_at      timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    CHECK (user_id IS NOT NULL OR phone IS NOT NULL)
);
CREATE UNIQUE INDEX ON business_customers (business_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX ON business_customers (business_id, phone)   WHERE phone IS NOT NULL;

-- ---------------------------------------------------------------------
-- 7. SCHEDULING (rules + exceptions; slots are computed by the availability engine)
-- ---------------------------------------------------------------------
CREATE TABLE availability_rules (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id        uuid NOT NULL,
    branch_id          uuid NOT NULL,
    provider_id        uuid NOT NULL,
    day_of_week        smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),   -- ISO: 1=Mon
    start_time         time NOT NULL,                                          -- branch-local time
    end_time           time NOT NULL,
    slot_minutes       int NOT NULL CHECK (slot_minutes > 0),
    walkin_reserved_slots smallint NOT NULL DEFAULT 0,       -- capacity held back from online booking
    valid_from         date NOT NULL DEFAULT current_date,
    valid_to           date,
    is_active          boolean NOT NULL DEFAULT true,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CHECK (end_time > start_time),
    CHECK (valid_to IS NULL OR valid_to >= valid_from),
    FOREIGN KEY (provider_id, business_id) REFERENCES provider_profiles(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (branch_id, business_id)   REFERENCES business_branches(id, business_id) ON DELETE CASCADE
);
CREATE INDEX ON availability_rules (provider_id, branch_id, day_of_week) WHERE is_active;

-- Leave, holidays, breaks, one-off blocks, or extra hours
CREATE TABLE availability_exceptions (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL,
    branch_id   uuid,
    provider_id uuid,
    resource_id uuid,
    kind        text NOT NULL CHECK (kind IN ('leave','holiday','break','blocked','extra_hours')),
    period      tstzrange NOT NULL,
    reason      text,
    created_by  uuid REFERENCES users(id),
    created_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (provider_id IS NOT NULL OR resource_id IS NOT NULL OR branch_id IS NOT NULL),
    FOREIGN KEY (provider_id, business_id) REFERENCES provider_profiles(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (branch_id, business_id)   REFERENCES business_branches(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (resource_id, business_id) REFERENCES resources(id, business_id) ON DELETE CASCADE
);
CREATE INDEX ON availability_exceptions USING gist (provider_id, period);
CREATE INDEX ON availability_exceptions USING gist (branch_id, period);

-- ---------------------------------------------------------------------
-- 8. PAYMENTS (defined before bookings because bookings reference orders)
-- ---------------------------------------------------------------------
CREATE TABLE coupons (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id      uuid REFERENCES businesses(id) ON DELETE CASCADE,  -- NULL = platform coupon
    code             citext NOT NULL,
    discount_type    text NOT NULL CHECK (discount_type IN ('percent','fixed')),
    discount_value   bigint NOT NULL CHECK (discount_value > 0),         -- percent (1-100) or minor units
    max_discount_minor bigint,
    min_order_minor  bigint NOT NULL DEFAULT 0,
    applies_to       text[] NOT NULL DEFAULT '{appointment,membership,class}',
    max_redemptions  int,
    per_user_limit   int NOT NULL DEFAULT 1,
    redeemed_count   int NOT NULL DEFAULT 0,
    valid_from       timestamptz NOT NULL DEFAULT now(),
    valid_until      timestamptz,
    is_active        boolean NOT NULL DEFAULT true,
    created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ON coupons (coalesce(business_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

CREATE TABLE payment_orders (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id       uuid NOT NULL REFERENCES businesses(id),
    customer_user_id  uuid REFERENCES users(id),
    purpose           text NOT NULL CHECK (purpose IN ('appointment','membership','class','platform_subscription','other')),
    reference_type    text,                                    -- 'appointment' | 'membership' | ...
    reference_id      uuid,
    amount_minor      bigint NOT NULL CHECK (amount_minor >= 0),
    discount_minor    bigint NOT NULL DEFAULT 0,
    tax_minor         bigint NOT NULL DEFAULT 0,
    currency          char(3) NOT NULL DEFAULT 'INR',
    coupon_id         uuid REFERENCES coupons(id),
    provider          text NOT NULL DEFAULT 'razorpay',
    provider_order_id text,
    status            text NOT NULL DEFAULT 'created'
                      CHECK (status IN ('created','attempted','paid','failed','expired','refunded','partially_refunded')),
    idempotency_key   text,
    expires_at        timestamptz,
    paid_at           timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    UNIQUE (provider, provider_order_id)
);
CREATE UNIQUE INDEX ON payment_orders (business_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX ON payment_orders (business_id, status, created_at DESC);
CREATE INDEX ON payment_orders (reference_type, reference_id);
CREATE INDEX ON payment_orders (customer_user_id);

CREATE TABLE payment_transactions (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id         uuid NOT NULL,
    payment_order_id    uuid NOT NULL,
    provider_payment_id text NOT NULL,
    status              text NOT NULL CHECK (status IN ('authorized','captured','failed','refunded')),
    amount_minor        bigint NOT NULL,
    method              text,                                   -- upi, card, netbanking, wallet
    fee_minor           bigint,
    failure_code        text,
    raw                 jsonb,
    occurred_at         timestamptz NOT NULL DEFAULT now(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider_payment_id),
    FOREIGN KEY (payment_order_id, business_id) REFERENCES payment_orders(id, business_id)
);
CREATE INDEX ON payment_transactions (payment_order_id);

-- Webhook inbox: verified, de-duplicated, replayable. Source of truth for payment events.
CREATE TABLE payment_webhook_events (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider         text NOT NULL,
    provider_event_id text NOT NULL,
    event_type       text NOT NULL,
    signature_valid  boolean NOT NULL,
    payload          jsonb NOT NULL,
    received_at      timestamptz NOT NULL DEFAULT now(),
    processed_at     timestamptz,
    attempts         int NOT NULL DEFAULT 0,
    processing_error text,
    UNIQUE (provider, provider_event_id)
);
CREATE INDEX ON payment_webhook_events (received_at) WHERE processed_at IS NULL;

CREATE TABLE refunds (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id            uuid NOT NULL,
    payment_order_id       uuid NOT NULL,
    payment_transaction_id uuid REFERENCES payment_transactions(id),
    amount_minor           bigint NOT NULL CHECK (amount_minor > 0),
    reason                 text,
    status                 text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','processing','processed','failed')),
    provider_refund_id     text UNIQUE,
    requested_by           uuid REFERENCES users(id),
    created_at             timestamptz NOT NULL DEFAULT now(),
    processed_at           timestamptz,
    FOREIGN KEY (payment_order_id, business_id) REFERENCES payment_orders(id, business_id)
);

CREATE TABLE invoices (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id      uuid NOT NULL REFERENCES businesses(id),
    payment_order_id uuid,
    invoice_number   text NOT NULL,
    subtotal_minor   bigint NOT NULL,
    tax_minor        bigint NOT NULL DEFAULT 0,
    total_minor      bigint NOT NULL,
    currency         char(3) NOT NULL DEFAULT 'INR',
    issued_at        timestamptz NOT NULL DEFAULT now(),
    pdf_path         text,
    UNIQUE (business_id, invoice_number),
    FOREIGN KEY (payment_order_id, business_id) REFERENCES payment_orders(id, business_id)
);

CREATE TABLE coupon_redemptions (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id        uuid NOT NULL REFERENCES coupons(id),
    user_id          uuid NOT NULL REFERENCES users(id),
    payment_order_id uuid NOT NULL REFERENCES payment_orders(id),
    redeemed_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (coupon_id, payment_order_id)
);

-- ---------------------------------------------------------------------
-- 9. APPOINTMENTS (concurrency-safe via exclusion constraints)
-- ---------------------------------------------------------------------
CREATE TABLE appointments (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id          uuid NOT NULL,
    branch_id            uuid NOT NULL,
    provider_id          uuid NOT NULL,
    service_id           uuid NOT NULL,
    resource_id          uuid,
    business_customer_id uuid NOT NULL,
    customer_user_id     uuid REFERENCES users(id),            -- NULL when reception books a guest
    dependent_id         uuid REFERENCES customer_dependents(id),
    booked_by_user_id    uuid REFERENCES users(id),
    source               text NOT NULL CHECK (source IN ('online','reception','phone','waitlist')),
    status               text NOT NULL DEFAULT 'scheduled'
                         CHECK (status IN ('held','scheduled','checked_in','in_progress','completed',
                                           'cancelled','no_show','expired','rescheduled')),
    starts_at            timestamptz NOT NULL,
    ends_at              timestamptz NOT NULL,
    buffer_before_minutes int NOT NULL DEFAULT 0,
    buffer_after_minutes  int NOT NULL DEFAULT 0,
    -- Occupied window including buffers; set by trigger from the columns above.
    block_starts_at      timestamptz NOT NULL,
    block_ends_at        timestamptz NOT NULL,
    block_range          tstzrange GENERATED ALWAYS AS (tstzrange(block_starts_at, block_ends_at, '[)')) STORED,
    hold_expires_at      timestamptz,                           -- only for status = 'held'
    reason               text,                                  -- visit reason (sensitive for clinics)
    intake               jsonb NOT NULL DEFAULT '{}',           -- answers to configurable form
    price_minor          bigint NOT NULL DEFAULT 0,
    currency             char(3) NOT NULL DEFAULT 'INR',
    payment_status       text NOT NULL DEFAULT 'unpaid'
                         CHECK (payment_status IN ('unpaid','pending','paid','pay_at_location','refunded','partially_refunded')),
    payment_order_id     uuid,
    checked_in_at        timestamptz,
    started_at           timestamptz,
    completed_at         timestamptz,
    cancelled_at         timestamptz,
    cancelled_by         uuid REFERENCES users(id),
    cancel_reason        text,
    rescheduled_from_id  uuid REFERENCES appointments(id),
    idempotency_key      text,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    CHECK (ends_at > starts_at),
    CHECK (status <> 'held' OR hold_expires_at IS NOT NULL),
    FOREIGN KEY (branch_id, business_id)            REFERENCES business_branches(id, business_id),
    FOREIGN KEY (provider_id, business_id)          REFERENCES provider_profiles(id, business_id),
    FOREIGN KEY (service_id, business_id)           REFERENCES services(id, business_id),
    FOREIGN KEY (resource_id, business_id)          REFERENCES resources(id, business_id),
    FOREIGN KEY (business_customer_id, business_id) REFERENCES business_customers(id, business_id),
    FOREIGN KEY (payment_order_id, business_id)     REFERENCES payment_orders(id, business_id),

    -- THE double-booking guard: one provider cannot have two live overlapping bookings.
    CONSTRAINT no_provider_overlap EXCLUDE USING gist
        (provider_id WITH =, block_range WITH &&)
        WHERE (status IN ('held','scheduled','checked_in','in_progress')),
    CONSTRAINT no_resource_overlap EXCLUDE USING gist
        (resource_id WITH =, block_range WITH &&)
        WHERE (resource_id IS NOT NULL AND status IN ('held','scheduled','checked_in','in_progress'))
);
CREATE UNIQUE INDEX ON appointments (business_id, booked_by_user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX ON appointments (business_id, branch_id, starts_at);
CREATE INDEX ON appointments (provider_id, starts_at);
CREATE INDEX ON appointments (customer_user_id, starts_at DESC);
CREATE INDEX ON appointments (business_customer_id, starts_at DESC);
CREATE INDEX ON appointments (hold_expires_at) WHERE status = 'held';

-- Sets the buffer-inclusive blocked window automatically
CREATE FUNCTION app.set_appointment_block() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.block_starts_at := NEW.starts_at - make_interval(mins => NEW.buffer_before_minutes);
    NEW.block_ends_at   := NEW.ends_at   + make_interval(mins => NEW.buffer_after_minutes);
    RETURN NEW;
END $$;
CREATE TRIGGER trg_appointment_block BEFORE INSERT OR UPDATE OF starts_at, ends_at, buffer_before_minutes, buffer_after_minutes
    ON appointments FOR EACH ROW EXECUTE FUNCTION app.set_appointment_block();

-- Multiple services in one salon visit (combined duration = sum of lines)
CREATE TABLE appointment_services (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id      uuid NOT NULL,
    appointment_id   uuid NOT NULL,
    service_id       uuid NOT NULL,
    name_snapshot    text NOT NULL,
    duration_minutes int NOT NULL,
    price_minor      bigint NOT NULL,
    position         smallint NOT NULL DEFAULT 1,
    FOREIGN KEY (appointment_id, business_id) REFERENCES appointments(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (service_id, business_id)     REFERENCES services(id, business_id)
);
CREATE INDEX ON appointment_services (appointment_id);

CREATE TABLE appointment_events (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    business_id    uuid NOT NULL,
    appointment_id uuid NOT NULL,
    event_type     text NOT NULL,                  -- booked, rescheduled, checked_in, cancelled, no_show...
    from_status    text,
    to_status      text,
    actor_user_id  uuid REFERENCES users(id),
    metadata       jsonb NOT NULL DEFAULT '{}',
    created_at     timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (appointment_id, business_id) REFERENCES appointments(id, business_id) ON DELETE CASCADE
);
CREATE INDEX ON appointment_events (appointment_id, created_at);

-- Releases expired slot holds so their time range becomes bookable again.
-- Call inside the booking transaction before inserting, and from a periodic job.
CREATE FUNCTION app.expire_stale_holds(p_provider uuid DEFAULT NULL) RETURNS int
LANGUAGE sql AS $$
    WITH u AS (
        UPDATE appointments SET status = 'expired'
        WHERE status = 'held' AND hold_expires_at < now()
          AND (p_provider IS NULL OR provider_id = p_provider)
        RETURNING 1)
    SELECT count(*)::int FROM u
$$;

-- ---------------------------------------------------------------------
-- 10. QUEUES (walk-ins + checked-in appointments; token is NOT a time slot)
-- ---------------------------------------------------------------------
CREATE TABLE queue_sessions (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id          uuid NOT NULL,
    branch_id            uuid NOT NULL,
    department_id        uuid,
    provider_id          uuid,
    session_date         date NOT NULL,                  -- branch-local date
    status               text NOT NULL DEFAULT 'open' CHECK (status IN ('scheduled','open','paused','closed')),
    token_prefix         text NOT NULL DEFAULT '',
    last_token_number    int NOT NULL DEFAULT 0,
    avg_service_minutes  int NOT NULL DEFAULT 10 CHECK (avg_service_minutes > 0),
    walkin_capacity      int,
    now_serving_entry_id uuid,
    delay_minutes        int NOT NULL DEFAULT 0,         -- doctor running late
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    FOREIGN KEY (branch_id, business_id)     REFERENCES business_branches(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (department_id, business_id) REFERENCES departments(id, business_id),
    FOREIGN KEY (provider_id, business_id)   REFERENCES provider_profiles(id, business_id)
);
CREATE UNIQUE INDEX one_queue_per_day ON queue_sessions
    (branch_id, coalesce(department_id, '00000000-0000-0000-0000-000000000000'::uuid),
     coalesce(provider_id,   '00000000-0000-0000-0000-000000000000'::uuid), session_date);

CREATE TABLE queue_entries (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id          uuid NOT NULL,
    queue_session_id     uuid NOT NULL,
    token_number         int NOT NULL,
    token_label          text NOT NULL,                  -- 'A014' shown to the patient
    business_customer_id uuid NOT NULL,
    customer_user_id     uuid REFERENCES users(id),
    appointment_id       uuid,                           -- set when an appointment patient checks in
    entry_type           text NOT NULL CHECK (entry_type IN ('walk_in','appointment_checkin')),
    priority             text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal','priority','emergency')),
    priority_rank        smallint NOT NULL DEFAULT 2,    -- 0=emergency, 1=priority, 2=normal (lower first)
    status               text NOT NULL DEFAULT 'waiting'
                         CHECK (status IN ('waiting','called','in_service','completed','skipped','no_show','left','cancelled')),
    effective_at         timestamptz NOT NULL DEFAULT now(),  -- ordering time (arrival, or appointment time)
    joined_at            timestamptz NOT NULL DEFAULT now(),
    called_at            timestamptz,
    service_started_at   timestamptz,
    completed_at         timestamptz,
    left_at              timestamptz,
    skip_count           smallint NOT NULL DEFAULT 0,
    estimated_start_at   timestamptz,
    notes                text,
    created_by           uuid REFERENCES users(id),
    idempotency_key      text,                           -- duplicate scans / double submits
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    UNIQUE (queue_session_id, token_number),
    FOREIGN KEY (queue_session_id, business_id)     REFERENCES queue_sessions(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (business_customer_id, business_id) REFERENCES business_customers(id, business_id),
    FOREIGN KEY (appointment_id, business_id)       REFERENCES appointments(id, business_id)
);
CREATE UNIQUE INDEX ON queue_entries (queue_session_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX one_live_entry_per_appointment ON queue_entries (appointment_id)
    WHERE appointment_id IS NOT NULL AND status IN ('waiting','called','in_service');
CREATE UNIQUE INDEX one_live_entry_per_customer ON queue_entries (queue_session_id, business_customer_id)
    WHERE status IN ('waiting','called','in_service');
CREATE INDEX queue_order_idx ON queue_entries (queue_session_id, priority_rank, effective_at, token_number)
    WHERE status = 'waiting';

ALTER TABLE queue_sessions ADD CONSTRAINT queue_sessions_now_serving_fk
    FOREIGN KEY (now_serving_entry_id) REFERENCES queue_entries(id) ON DELETE SET NULL;

-- Append-only history (reorders/overrides must carry a reason)
CREATE TABLE queue_events (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    business_id      uuid NOT NULL,
    queue_session_id uuid NOT NULL,
    queue_entry_id   uuid,
    event_type       text NOT NULL,        -- joined, called, skipped, reordered, priority_set, left, completed...
    from_status      text,
    to_status        text,
    actor_user_id    uuid REFERENCES users(id),
    actor_kind       text NOT NULL DEFAULT 'staff' CHECK (actor_kind IN ('staff','customer','system')),
    reason           text,
    metadata         jsonb NOT NULL DEFAULT '{}',
    created_at       timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (queue_session_id, business_id) REFERENCES queue_sessions(id, business_id) ON DELETE CASCADE
);
CREATE INDEX ON queue_events (queue_session_id, created_at);
CREATE INDEX ON queue_events (queue_entry_id);

-- QR / link credentials. Only a hash is stored; the QR URL carries the raw random token.
CREATE TABLE queue_token_credentials (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id    uuid NOT NULL,
    queue_entry_id uuid NOT NULL,
    token_hash     bytea NOT NULL UNIQUE,            -- sha256(raw token, 32+ random bytes)
    expires_at     timestamptz NOT NULL,
    revoked_at     timestamptz,
    last_used_at   timestamptz,
    otp_attempts   smallint NOT NULL DEFAULT 0,      -- rate-limit OTP recovery
    created_at     timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (queue_entry_id, business_id) REFERENCES queue_entries(id, business_id) ON DELETE CASCADE
);
CREATE INDEX ON queue_token_credentials (queue_entry_id);

-- Cancellation-to-waitlist: a freed slot is offered to an eligible waiting entry
CREATE TABLE queue_offers (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id            uuid NOT NULL,
    queue_session_id       uuid NOT NULL,
    released_appointment_id uuid NOT NULL,
    provider_id            uuid NOT NULL,
    slot_range             tstzrange NOT NULL,
    offered_to_entry_id    uuid NOT NULL,
    policy                 text NOT NULL CHECK (policy IN ('auto_allocate','offer_and_accept')),
    status                 text NOT NULL DEFAULT 'offered'
                           CHECK (status IN ('offered','accepted','declined','expired','withdrawn')),
    offered_at             timestamptz NOT NULL DEFAULT now(),
    expires_at             timestamptz NOT NULL,
    responded_at           timestamptz,
    resulting_appointment_id uuid,
    FOREIGN KEY (queue_session_id, business_id)       REFERENCES queue_sessions(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (released_appointment_id, business_id) REFERENCES appointments(id, business_id),
    FOREIGN KEY (offered_to_entry_id, business_id)    REFERENCES queue_entries(id, business_id),
    FOREIGN KEY (resulting_appointment_id, business_id) REFERENCES appointments(id, business_id),
    -- a slot can have only one live offer at a time
    CONSTRAINT one_live_offer_per_slot EXCLUDE USING gist (provider_id WITH =, slot_range WITH &&)
        WHERE (status = 'offered')
);
CREATE INDEX ON queue_offers (offered_to_entry_id, status);

-- Atomic, gap-free per-session token allocation (call inside the entry-creating transaction)
CREATE FUNCTION app.allocate_queue_token(p_session uuid)
RETURNS TABLE (token_number int, token_label text) LANGUAGE sql AS $$
    UPDATE queue_sessions s
       SET last_token_number = s.last_token_number + 1
     WHERE s.id = p_session AND s.status IN ('scheduled','open','paused')
 RETURNING s.last_token_number,
           s.token_prefix || lpad(s.last_token_number::text, 3, '0')
$$;

-- Live position & rough wait estimate; security_invoker keeps RLS in force
CREATE VIEW v_queue_live WITH (security_invoker = true) AS
SELECT q.*,
       s.avg_service_minutes,
       s.delay_minutes,
       CASE WHEN q.rn IS NOT NULL THEN q.rn - 1 END AS patients_ahead,
       CASE WHEN q.rn IS NOT NULL THEN (q.rn - 1) * s.avg_service_minutes + s.delay_minutes END AS est_wait_minutes
FROM (
    SELECT e.id AS queue_entry_id, e.business_id, e.queue_session_id, e.token_number, e.token_label, e.status,
           CASE WHEN e.status = 'waiting' THEN
               row_number() OVER (PARTITION BY e.queue_session_id, (e.status = 'waiting')
                                  ORDER BY e.priority_rank, e.effective_at, e.token_number)
           END AS rn
    FROM queue_entries e
) q
JOIN queue_sessions s ON s.id = q.queue_session_id;

-- ---------------------------------------------------------------------
-- 11. GYM: memberships, access, attendance, classes
-- ---------------------------------------------------------------------
CREATE TABLE membership_plans (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id      uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    name             text NOT NULL,
    description      text,
    duration_unit    text NOT NULL CHECK (duration_unit IN ('day','month','year')),
    duration_count   int  NOT NULL CHECK (duration_count > 0),    -- 1 month, 3 months, 6 months, 1 year, 45 days
    price_minor      bigint NOT NULL CHECK (price_minor >= 0),
    currency         char(3) NOT NULL DEFAULT 'INR',
    access_scope     text NOT NULL DEFAULT 'all_facilities' CHECK (access_scope IN ('all_facilities','selected_facilities')),
    branch_scope     text NOT NULL DEFAULT 'single_branch'  CHECK (branch_scope IN ('single_branch','all_branches')),
    start_rule       text NOT NULL DEFAULT 'on_purchase'    CHECK (start_rule IN ('on_purchase','on_first_checkin','chosen_date')),
    max_freeze_days  int NOT NULL DEFAULT 0,
    max_freeze_count int NOT NULL DEFAULT 0,
    grace_days       int NOT NULL DEFAULT 0,
    benefits         jsonb NOT NULL DEFAULT '[]',
    is_active        boolean NOT NULL DEFAULT true,
    sort_order       int NOT NULL DEFAULT 0,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id)
);

CREATE TABLE membership_plan_facilities (
    plan_id     uuid NOT NULL,
    facility_id uuid NOT NULL,
    business_id uuid NOT NULL,
    PRIMARY KEY (plan_id, facility_id),
    FOREIGN KEY (plan_id, business_id)     REFERENCES membership_plans(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (facility_id, business_id) REFERENCES facilities(id, business_id) ON DELETE CASCADE
);

CREATE TABLE memberships (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id          uuid NOT NULL,
    home_branch_id       uuid,
    business_customer_id uuid NOT NULL,
    customer_user_id     uuid REFERENCES users(id),
    plan_id              uuid NOT NULL,
    plan_snapshot        jsonb NOT NULL,               -- price/terms at purchase time
    status               text NOT NULL DEFAULT 'pending_payment'
                         CHECK (status IN ('pending_payment','active','frozen','expired','cancelled')),
    starts_on            date,
    ends_on              date,
    total_frozen_days    int NOT NULL DEFAULT 0,
    payment_order_id     uuid,
    renewed_from_id      uuid REFERENCES memberships(id),
    activated_at         timestamptz,
    cancelled_at         timestamptz,
    cancel_reason        text,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on),
    CHECK (status NOT IN ('active','frozen') OR (starts_on IS NOT NULL AND ends_on IS NOT NULL)),
    FOREIGN KEY (home_branch_id, business_id)       REFERENCES business_branches(id, business_id),
    FOREIGN KEY (business_customer_id, business_id) REFERENCES business_customers(id, business_id),
    FOREIGN KEY (plan_id, business_id)              REFERENCES membership_plans(id, business_id),
    FOREIGN KEY (payment_order_id, business_id)     REFERENCES payment_orders(id, business_id)
);
CREATE INDEX ON memberships (customer_user_id);
CREATE INDEX ON memberships (business_id, status, ends_on);

CREATE TABLE membership_freezes (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id   uuid NOT NULL,
    membership_id uuid NOT NULL,
    starts_on     date NOT NULL,
    ends_on       date NOT NULL,
    status        text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','active','completed','cancelled')),
    reason        text,
    approved_by   uuid REFERENCES users(id),
    created_at    timestamptz NOT NULL DEFAULT now(),
    CHECK (ends_on >= starts_on),
    FOREIGN KEY (membership_id, business_id) REFERENCES memberships(id, business_id) ON DELETE CASCADE,
    CONSTRAINT no_overlapping_freezes EXCLUDE USING gist
        (membership_id WITH =, daterange(starts_on, ends_on, '[]') WITH &&)
        WHERE (status IN ('scheduled','active'))
);

-- Rotating QR secret per membership (encrypt at rest; the QR shows a short-lived signed code)
CREATE TABLE membership_credentials (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id      uuid NOT NULL,
    membership_id    uuid NOT NULL,
    secret_encrypted bytea NOT NULL,
    version          int NOT NULL DEFAULT 1,
    revoked_at       timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (membership_id, business_id) REFERENCES memberships(id, business_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX one_active_credential ON membership_credentials (membership_id) WHERE revoked_at IS NULL;

CREATE TABLE attendance_records (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id      uuid NOT NULL,
    branch_id        uuid NOT NULL,
    membership_id    uuid NOT NULL,
    facility_id      uuid,
    checked_in_at    timestamptz NOT NULL DEFAULT now(),
    checked_out_at   timestamptz,
    method           text NOT NULL DEFAULT 'qr' CHECK (method IN ('qr','manual')),
    scanned_by       uuid REFERENCES users(id),
    FOREIGN KEY (membership_id, business_id) REFERENCES memberships(id, business_id),
    FOREIGN KEY (branch_id, business_id)     REFERENCES business_branches(id, business_id),
    FOREIGN KEY (facility_id, business_id)   REFERENCES facilities(id, business_id)
);
CREATE INDEX ON attendance_records (membership_id, checked_in_at DESC);
CREATE INDEX ON attendance_records (business_id, branch_id, checked_in_at);

-- Every scan outcome, including denials (for audits and abuse detection)
CREATE TABLE checkin_attempts (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    business_id   uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    branch_id     uuid NOT NULL,
    membership_id uuid,
    result        text NOT NULL CHECK (result IN ('granted','expired','frozen','wrong_branch','no_facility_access',
                                                  'invalid_code','replayed','suspended')),
    detail        text,
    scanned_by    uuid REFERENCES users(id),
    scanned_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON checkin_attempts (business_id, scanned_at DESC);

CREATE TABLE trainer_assignments (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id   uuid NOT NULL,
    membership_id uuid NOT NULL,
    provider_id   uuid NOT NULL,
    is_active     boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (membership_id, business_id) REFERENCES memberships(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (provider_id, business_id)   REFERENCES provider_profiles(id, business_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ON trainer_assignments (membership_id, provider_id) WHERE is_active;

CREATE TABLE class_sessions (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id         uuid NOT NULL,
    branch_id           uuid NOT NULL,
    facility_id         uuid,
    service_id          uuid,
    trainer_provider_id uuid,
    title               text NOT NULL,
    starts_at           timestamptz NOT NULL,
    ends_at             timestamptz NOT NULL,
    capacity            int NOT NULL CHECK (capacity > 0),
    waitlist_capacity   int NOT NULL DEFAULT 0,
    status              text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','cancelled','completed')),
    recurrence_rule     text,                              -- RFC 5545 RRULE when generated from a series
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, business_id),
    CHECK (ends_at > starts_at),
    FOREIGN KEY (branch_id, business_id)           REFERENCES business_branches(id, business_id),
    FOREIGN KEY (facility_id, business_id)         REFERENCES facilities(id, business_id),
    FOREIGN KEY (service_id, business_id)          REFERENCES services(id, business_id),
    FOREIGN KEY (trainer_provider_id, business_id) REFERENCES provider_profiles(id, business_id)
);
CREATE INDEX ON class_sessions (business_id, branch_id, starts_at);

CREATE TABLE class_bookings (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id          uuid NOT NULL,
    class_session_id     uuid NOT NULL,
    business_customer_id uuid NOT NULL,
    customer_user_id     uuid REFERENCES users(id),
    membership_id        uuid,
    status               text NOT NULL DEFAULT 'booked'
                         CHECK (status IN ('booked','waitlisted','attended','no_show','cancelled')),
    waitlist_position    int,
    booked_at            timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (class_session_id, business_id)     REFERENCES class_sessions(id, business_id) ON DELETE CASCADE,
    FOREIGN KEY (business_customer_id, business_id) REFERENCES business_customers(id, business_id),
    FOREIGN KEY (membership_id, business_id)        REFERENCES memberships(id, business_id)
);
CREATE UNIQUE INDEX ON class_bookings (class_session_id, business_customer_id) WHERE status IN ('booked','waitlisted');
CREATE INDEX ON class_bookings (class_session_id, status);

-- ---------------------------------------------------------------------
-- 12. ENGAGEMENT: notifications, reviews, support
-- ---------------------------------------------------------------------
CREATE TABLE notifications (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id         uuid REFERENCES businesses(id) ON DELETE CASCADE,
    user_id             uuid REFERENCES users(id) ON DELETE CASCADE,
    recipient_phone     text,                              -- guests without an account (queue SMS)
    recipient_email     citext,
    channel             text NOT NULL CHECK (channel IN ('in_app','email','sms','push','whatsapp')),
    event_type          text NOT NULL,                     -- appointment.booked, queue.nearing_turn, ...
    template_code       text,
    payload             jsonb NOT NULL DEFAULT '{}',
    related_type        text,
    related_id          uuid,
    status              text NOT NULL DEFAULT 'queued'
                        CHECK (status IN ('queued','sent','delivered','failed','suppressed','read')),
    dedupe_key          text,                              -- makes sends idempotent
    provider_message_id text,
    error               text,
    scheduled_for       timestamptz NOT NULL DEFAULT now(),
    sent_at             timestamptz,
    created_at          timestamptz NOT NULL DEFAULT now(),
    CHECK (user_id IS NOT NULL OR recipient_phone IS NOT NULL OR recipient_email IS NOT NULL)
);
CREATE UNIQUE INDEX ON notifications (dedupe_key, channel) WHERE dedupe_key IS NOT NULL;
CREATE INDEX ON notifications (scheduled_for) WHERE status = 'queued';
CREATE INDEX ON notifications (user_id, created_at DESC);

CREATE TABLE notification_preferences (
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel    text NOT NULL,
    event_type text NOT NULL,
    enabled    boolean NOT NULL DEFAULT true,
    PRIMARY KEY (user_id, channel, event_type)
);

CREATE TABLE push_devices (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform   text NOT NULL CHECK (platform IN ('web','android','ios')),
    token      text NOT NULL UNIQUE,                       -- FCM token
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reviews (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id        uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    customer_user_id   uuid NOT NULL REFERENCES users(id),
    provider_id        uuid,
    appointment_id     uuid,
    membership_id      uuid,
    rating             smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment            text,
    is_verified        boolean NOT NULL DEFAULT true,       -- tied to a completed visit / membership
    status             text NOT NULL DEFAULT 'published' CHECK (status IN ('pending','published','hidden')),
    business_response  text,
    responded_at       timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CHECK (appointment_id IS NOT NULL OR membership_id IS NOT NULL),
    FOREIGN KEY (provider_id, business_id)    REFERENCES provider_profiles(id, business_id),
    FOREIGN KEY (appointment_id, business_id) REFERENCES appointments(id, business_id),
    FOREIGN KEY (membership_id, business_id)  REFERENCES memberships(id, business_id)
);
CREATE UNIQUE INDEX ON reviews (appointment_id) WHERE appointment_id IS NOT NULL;
CREATE UNIQUE INDEX ON reviews (membership_id)  WHERE membership_id  IS NOT NULL;
CREATE INDEX ON reviews (business_id, status, created_at DESC);

CREATE TABLE support_tickets (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id    uuid REFERENCES businesses(id) ON DELETE SET NULL,
    raised_by      uuid NOT NULL REFERENCES users(id),
    category       text NOT NULL,                         -- complaint, billing, technical
    subject        text NOT NULL,
    status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','resolved','closed')),
    priority       text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
    assigned_to    uuid REFERENCES users(id),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    resolved_at    timestamptz
);

CREATE TABLE support_ticket_messages (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id  uuid NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    author_id  uuid NOT NULL REFERENCES users(id),
    body       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 13. GOVERNANCE: audit log (partitioned) and transactional outbox
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (
    id            uuid NOT NULL DEFAULT gen_random_uuid(),
    business_id   uuid,                                   -- NULL for platform-level actions
    actor_user_id uuid,
    actor_kind    text NOT NULL DEFAULT 'user' CHECK (actor_kind IN ('user','system','super_admin')),
    action        text NOT NULL,                          -- queue.reorder, role.assign, patient.record_view, refund.create
    entity_type   text,
    entity_id     uuid,
    before_data   jsonb,
    after_data    jsonb,
    reason        text,
    ip_address    inet,
    user_agent    text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);
CREATE TABLE audit_logs_default PARTITION OF audit_logs DEFAULT;   -- add monthly partitions (pg_partman)
CREATE INDEX ON audit_logs (business_id, created_at DESC);
CREATE INDEX ON audit_logs (entity_type, entity_id);

-- Written in the same transaction as the state change; a worker publishes to
-- realtime / queues / notifications. Guarantees no lost events.
CREATE TABLE outbox_events (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    business_id    uuid,
    aggregate_type text NOT NULL,
    aggregate_id   uuid NOT NULL,
    event_type     text NOT NULL,
    payload        jsonb NOT NULL DEFAULT '{}',
    available_at   timestamptz NOT NULL DEFAULT now(),
    processed_at   timestamptz,
    attempts       int NOT NULL DEFAULT 0,
    last_error     text,
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON outbox_events (available_at) WHERE processed_at IS NULL;

-- ---------------------------------------------------------------------
-- 14. HELPER FUNCTIONS
-- ---------------------------------------------------------------------
CREATE FUNCTION app.touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

-- Gap-free per-business counter, e.g. app.next_counter(biz, 'invoice')
CREATE FUNCTION app.next_counter(p_business uuid, p_name text) RETURNS bigint LANGUAGE sql AS $$
    INSERT INTO business_counters AS c (business_id, name, value) VALUES (p_business, p_name, 1)
    ON CONFLICT (business_id, name) DO UPDATE SET value = c.value + 1
    RETURNING value
$$;

DO $$
DECLARE t text;
BEGIN
    FOR t IN
        SELECT c.relname FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'updated_at' AND NOT a.attisdropped
        WHERE n.nspname = 'public' AND c.relkind = 'r'
    LOOP
        EXECUTE format('CREATE TRIGGER trg_touch_updated_at BEFORE UPDATE ON %I
                        FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at()', t);
    END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- 15. SEED DATA: categories, plans, permissions, system role templates
-- ---------------------------------------------------------------------
INSERT INTO business_categories (code, name, sort_order, default_config) VALUES
 ('hospital', 'Hospitals & Clinics',   1, '{"queue":true,"appointments":true,"memberships":false}'),
 ('salon',    'Salons & Beauty',       2, '{"queue":true,"appointments":true,"memberships":false}'),
 ('gym',      'Gyms & Fitness',        3, '{"queue":false,"appointments":true,"memberships":true}');

INSERT INTO platform_plans (code, name, price_minor, limits, features) VALUES
 ('free',         'Free',          0,      '{"branches":1,"providers":2,"bookings_per_month":100}', '{"custom_domain":false,"whatsapp":false,"analytics":"basic"}'),
 ('starter',      'Starter',       99900,  '{"branches":1,"providers":10,"bookings_per_month":1000}', '{"custom_domain":false,"whatsapp":false,"analytics":"basic"}'),
 ('professional', 'Professional',  299900, '{"branches":5,"providers":50,"bookings_per_month":10000}', '{"custom_domain":true,"whatsapp":true,"analytics":"advanced"}'),
 ('enterprise',   'Enterprise',    0,      '{}', '{"custom_domain":true,"whatsapp":true,"analytics":"advanced","sso":true}');

INSERT INTO permissions (code, description) VALUES
 ('business.manage',        'Edit business profile and branding'),
 ('branch.manage',          'Create and edit branches'),
 ('staff.manage',           'Invite staff and assign roles'),
 ('service.manage',         'Manage services, plans and pricing'),
 ('schedule.manage',        'Manage provider schedules and exceptions'),
 ('schedule.manage_own',    'Manage own schedule'),
 ('appointment.read',       'View appointments'),
 ('appointment.manage',     'Create, move and cancel appointments'),
 ('appointment.read_own',   'View own assigned appointments'),
 ('customer.read',          'View customer contact details'),
 ('customer.sensitive_read','View visit reasons and health-related details'),
 ('queue.read',             'View queues'),
 ('queue.manage',           'Register walk-ins and operate the queue'),
 ('queue.override',         'Reorder queue / set priority (reason required)'),
 ('membership.manage',      'Manage memberships, freezes and renewals'),
 ('membership.checkin',     'Scan and approve gym check-ins'),
 ('class.manage',           'Manage classes and bookings'),
 ('finance.read',           'View payments, invoices and revenue'),
 ('finance.refund',         'Issue refunds'),
 ('report.read',            'View operational reports'),
 ('coupon.manage',          'Manage offers and coupons'),
 ('review.respond',         'Respond to reviews'),
 ('audit.read',             'View audit logs'),
 ('settings.manage',        'Change booking, queue and notification policies');

INSERT INTO roles (business_id, code, name, is_system) VALUES
 (NULL, 'owner',        'Owner',         true),
 (NULL, 'manager',      'Manager',       true),
 (NULL, 'receptionist', 'Receptionist',  true),
 (NULL, 'provider',     'Service Provider', true);

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r, permissions p
WHERE r.business_id IS NULL AND r.code = 'owner';

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r JOIN permissions p ON p.code IN (
  'service.manage','schedule.manage','appointment.read','appointment.manage','customer.read','queue.read',
  'queue.manage','queue.override','membership.manage','membership.checkin','class.manage','report.read',
  'coupon.manage','review.respond','settings.manage')
WHERE r.business_id IS NULL AND r.code = 'manager';

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r JOIN permissions p ON p.code IN (
  'appointment.read','appointment.manage','customer.read','queue.read','queue.manage','membership.checkin','class.manage')
WHERE r.business_id IS NULL AND r.code = 'receptionist';

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r JOIN permissions p ON p.code IN (
  'schedule.manage_own','appointment.read_own','customer.sensitive_read','queue.read')
WHERE r.business_id IS NULL AND r.code = 'provider';

-- ---------------------------------------------------------------------
-- 16. ROW LEVEL SECURITY (defence in depth)
-- The API opens each transaction with:   SET LOCAL app.user_id = '<uuid>';
-- and connects as a role that does NOT bypass RLS. Server-side checks still
-- decide fine-grained permissions; RLS guarantees tenant isolation even if a
-- query forgets its WHERE business_id = ... clause.
-- ---------------------------------------------------------------------
CREATE FUNCTION app.current_user_id() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;

CREATE FUNCTION app.is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = app.current_user_id())
$$;

CREATE FUNCTION app.my_business_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT coalesce(array_agg(business_id), '{}')
    FROM business_members
    WHERE user_id = app.current_user_id() AND status = 'active'
$$;

-- p_branch NULL = "in any branch the user is assigned to"
CREATE FUNCTION app.has_permission(p_business uuid, p_branch uuid, p_perm text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
    SELECT EXISTS (
        SELECT 1
        FROM business_members m
        JOIN member_roles mr      ON mr.member_id = m.id
        JOIN role_permissions rp  ON rp.role_id = mr.role_id
        WHERE m.business_id = p_business
          AND m.user_id = app.current_user_id()
          AND m.status = 'active'
          AND rp.permission_code = p_perm
          AND (p_branch IS NULL OR mr.branch_id IS NULL OR mr.branch_id = p_branch)
    ) OR app.is_platform_admin()
$$;

-- Generic tenant isolation for every table that has a business_id column
DO $$
DECLARE t text;
BEGIN
    FOR t IN
        SELECT c.relname FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'business_id' AND NOT a.attisdropped
        WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND NOT c.relispartition
          AND c.relname NOT IN ('payment_orders','payment_transactions','refunds','invoices','audit_logs')
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format($p$CREATE POLICY tenant_member_access ON %I
            USING (business_id IN (SELECT unnest(app.my_business_ids())) OR (SELECT app.is_platform_admin()))$p$, t);
    END LOOP;
END $$;

-- Finance and audit data need a specific permission, not just membership
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['payment_orders','payment_transactions','refunds','invoices'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format($p$CREATE POLICY finance_permission_read ON %I FOR SELECT
            USING (app.has_permission(business_id, NULL, 'finance.read'))$p$, t);
    END LOOP;
END $$;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_permission_read ON audit_logs FOR SELECT
    USING (business_id IS NOT NULL AND app.has_permission(business_id, NULL, 'audit.read') OR app.is_platform_admin());

-- Businesses themselves + public marketplace visibility
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY business_public_read ON businesses FOR SELECT USING (status = 'approved' AND deleted_at IS NULL);
CREATE POLICY business_member_access ON businesses
    USING (id IN (SELECT unnest(app.my_business_ids())) OR (SELECT app.is_platform_admin()));

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['business_branches','services','provider_profiles','facilities',
                             'membership_plans','service_categories','departments'] LOOP
        EXECUTE format($p$CREATE POLICY public_catalogue_read ON %I FOR SELECT
            USING (EXISTS (SELECT 1 FROM businesses b WHERE b.id = business_id AND b.status = 'approved'))$p$, t);
    END LOOP;
END $$;
CREATE POLICY public_reviews_read ON reviews FOR SELECT USING (status = 'published');

-- System role templates are readable by any signed-in user
CREATE POLICY system_roles_read ON roles FOR SELECT USING (business_id IS NULL);

-- Customers see their own rows across all businesses (unified account area)
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['appointments','queue_entries','memberships','class_bookings','payment_orders'] LOOP
        EXECUTE format($p$CREATE POLICY customer_own_rows ON %I FOR SELECT
            USING (customer_user_id = app.current_user_id())$p$, t);
    END LOOP;
END $$;
CREATE POLICY customer_reviews_own ON reviews USING (customer_user_id = app.current_user_id());

-- Personal tables
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['customer_dependents','notifications','notification_preferences','push_devices'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format($p$CREATE POLICY own_rows ON %I USING (user_id = app.current_user_id())$p$, t);
    END LOOP;
END $$;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY users_self ON users USING (id = app.current_user_id() OR app.is_platform_admin());

-- NOTE: guest queue tracking (QR link, no login) and payment webhooks are served by the
-- API using a privileged service role after validating the token hash / webhook signature.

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
