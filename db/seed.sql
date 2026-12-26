-- =====================================================================
-- Turno Development Seed Data
-- Demo password for all seeded accounts: Password123!
-- Demo QR tracker links:
--   /q/demo-token-c002
--   /q/demo-token-c003
-- =====================================================================

BEGIN;

-- 1. Users
INSERT INTO users (id, email, phone, full_name, status, email_verified_at, phone_verified_at) VALUES
  ('00000000-0000-0000-0000-000000000001', 'admin@turno.local',       '+919000000001', 'Platform Admin',     'active', now(), now()),
  ('10000000-0000-0000-0000-000000000001', 'owner@apollocare.local',  '+919000000011', 'Dr. Vikram Rao',     'active', now(), now()),
  ('10000000-0000-0000-0000-000000000002', 'manager@apollocare.local','+919000000012', 'Meera Nair',         'active', now(), now()),
  ('10000000-0000-0000-0000-000000000003', 'reception@apollocare.local','+919000000013','Kavya Hegde',       'active', now(), now()),
  ('10000000-0000-0000-0000-000000000004', 'priya@apollocare.local',  '+919000000014', 'Dr. Priya Sharma',   'active', now(), now()),
  ('10000000-0000-0000-0000-000000000005', 'arjun@apollocare.local',  '+919000000015', 'Dr. Arjun Mehta',    'active', now(), now()),
  ('20000000-0000-0000-0000-000000000001', 'customer@turno.local',    '+919876543210', 'Rohan Kulkarni',     'active', now(), now()),
  ('20000000-0000-0000-0000-000000000002', 'ananya@turno.local',      '+919876543211', 'Ananya Iyer',        'active', now(), now()),
  ('30000000-0000-0000-0000-000000000001', 'owner@ironpulse.local',   '+919000000021', 'Siddharth Verma',    'active', now(), now()),
  ('40000000-0000-0000-0000-000000000001', 'owner@auraclinic.local',  '+919000000031', 'Dr. Sneha Kapoor',   'active', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_credentials (user_id, password_hash)
SELECT id, 'scrypt:turno-dev-salt-01:73d628ecc5413b71bc7644f3789d3efc2a49aa9fed0abafd1dbc403de729a96990241bdbbeddf8439716444bb5a364480fa0ae56685cac21ba0a947a0da0f803'
FROM users WHERE email IN ('admin@turno.local','owner@apollocare.local','manager@apollocare.local','reception@apollocare.local','priya@apollocare.local','arjun@apollocare.local','customer@turno.local','ananya@turno.local','owner@ironpulse.local','owner@auraclinic.local','owner@luxeglow.local','meera@luxeglow.local','vikram@ironpulse.local')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO platform_admins (user_id, role) VALUES
  ('00000000-0000-0000-0000-000000000001', 'super_admin')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO customer_dependents (id, user_id, full_name, relationship, date_of_birth, gender) VALUES
  ('21000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Aarav Kulkarni', 'Child', '2018-05-14', 'male')
ON CONFLICT (id) DO NOTHING;

-- 2. Businesses (Demo Clinic, Demo Gym, Pending Clinic Application)
INSERT INTO businesses (id, category_code, slug, name, legal_name, tagline, description, brand, contact_email, contact_phone, status, approved_at, approved_by, owner_user_id, settings, rating_avg, rating_count)
VALUES
  (
    'b1000000-0000-0000-0000-000000000001',
    'hospital',
    'apollo-care',
    'Apollo Care Clinic',
    'Apollo Care Medical Services Pvt Ltd',
    'Trusted multi-specialty outpatient care with live digital queue tracking',
    'Multi-specialty clinic offering cardiology, general medicine, and preventive health consultations with seamless online booking and real-time QR walk-in queues.',
    '{"primaryColor":"#0f766e","accentColor":"#0284c7","showReviews":true,"showDoctors":true}',
    'care@apollocare.local',
    '+918040001100',
    'approved',
    now(),
    '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    '{"waitlistPolicy":"offer_and_accept","waitlistOfferExpiryMinutes":10,"holdDurationMinutes":10,"cancellationWindowMinutes":120,"allowFamilyBookings":true,"allowGuestQueueWithoutAccount":true}',
    4.80,
    42
  ),
  (
    'b2000000-0000-0000-0000-000000000001',
    'gym',
    'ironpulse-fitness',
    'IronPulse Fitness',
    'IronPulse Athletics LLP',
    'Strength, cardio, and mindful recovery under one roof',
    'Modern fitness centre with dedicated strength, cardio, and yoga zones plus flexible monthly, quarterly, and annual memberships.',
    '{"primaryColor":"#b45309","accentColor":"#ea580c","showFacilities":true,"showPlans":true}',
    'hello@ironpulse.local',
    '+918040002200',
    'approved',
    now(),
    '00000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000001',
    '{"allowFreeze":true,"maxFreezeDays":30}',
    4.65,
    19
  ),
  (
    'b3000000-0000-0000-0000-000000000001',
    'hospital',
    'aura-clinic',
    'Aura Skin & Hair Clinic',
    'Aura Dermatology Associates',
    'Evidence-based dermatology & trichology',
    'Pending verification clinic application for Super Admin review.',
    '{"primaryColor":"#4338ca","accentColor":"#6366f1"}',
    'desk@auraclinic.local',
    '+918040003300',
    'pending_review',
    NULL,
    NULL,
    '40000000-0000-0000-0000-000000000001',
    '{"waitlistPolicy":"auto_allocate","holdDurationMinutes":10}',
    0,
    0
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO business_subscriptions (id, business_id, plan_code, status, current_period_start, current_period_end)
VALUES
  ('72c81ce2-eae9-522a-96e9-aa4bfa67c540', 'b1000000-0000-0000-0000-000000000001', 'professional', 'active', now(), now() + interval '30 days'),
  ('327f6a4d-cbd9-5460-a569-09d3f9ee3003', 'b2000000-0000-0000-0000-000000000001', 'starter',      'active', now(), now() + interval '30 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO verification_documents (id, business_id, doc_type, storage_path, status)
VALUES
  ('f70cace6-67f6-53ab-8a8c-a3cdfef21be3', 'b3000000-0000-0000-0000-000000000001', 'registration', '/uploads/verification/aura-clinical-establishment.pdf', 'pending')
ON CONFLICT (id) DO NOTHING;

-- Clone system role templates into seeded businesses
SELECT app.clone_system_roles_for_business('b1000000-0000-0000-0000-000000000001');
SELECT app.clone_system_roles_for_business('b2000000-0000-0000-0000-000000000001');
SELECT app.clone_system_roles_for_business('b3000000-0000-0000-0000-000000000001');

-- 3. Branches
INSERT INTO business_branches (id, business_id, name, slug, address_line1, city, state, postal_code, country_code, latitude, longitude, timezone, phone, operating_hours)
VALUES
  (
    '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe',
    'b1000000-0000-0000-0000-000000000001',
    'Indiranagar Main',
    'indiranagar',
    '100 Feet Road, HAL 2nd Stage',
    'Bengaluru',
    'Karnataka',
    '560038',
    'IN',
    12.978369,
    77.640836,
    'Asia/Kolkata',
    '+918040001101',
    '{"mon":[["09:00","13:00"],["14:00","18:00"]],"tue":[["09:00","13:00"],["14:00","18:00"]],"wed":[["09:00","13:00"],["14:00","18:00"]],"thu":[["09:00","13:00"],["14:00","18:00"]],"fri":[["09:00","13:00"],["14:00","18:00"]],"sat":[["09:00","13:00"]]}'
  ),
  (
    '52bff66a-5c78-5d73-8b63-b0efa428e91b',
    'b1000000-0000-0000-0000-000000000001',
    'Koramangala Wing',
    'koramangala',
    '80 Feet Road, 4th Block',
    'Bengaluru',
    'Karnataka',
    '560034',
    'IN',
    12.935193,
    77.624481,
    'Asia/Kolkata',
    '+918040001102',
    '{"mon":[["09:00","13:00"],["14:00","18:00"]],"tue":[["09:00","13:00"],["14:00","18:00"]],"wed":[["09:00","13:00"],["14:00","18:00"]],"thu":[["09:00","13:00"],["14:00","18:00"]],"fri":[["09:00","13:00"],["14:00","18:00"]]}'
  ),
  (
    'ecc3096a-48ea-5a3e-812b-82791e26a7ab',
    'b2000000-0000-0000-0000-000000000001',
    'HSR Layout Flagship',
    'hsr-layout',
    '27th Main Road, Sector 1',
    'Bengaluru',
    'Karnataka',
    '560102',
    'IN',
    12.912118,
    77.644555,
    'Asia/Kolkata',
    '+918040002201',
    '{"mon":[["05:30","22:00"]],"tue":[["05:30","22:00"]],"wed":[["05:30","22:00"]],"thu":[["05:30","22:00"]],"fri":[["05:30","22:00"]],"sat":[["06:00","21:00"]],"sun":[["07:00","14:00"]]}'
  ),
  (
    '316b7eec-60d9-53c3-9dcf-559fab8fa8c0',
    'b3000000-0000-0000-0000-000000000001',
    'Jayanagar Centre',
    'jayanagar',
    '11th Main Road, 4th Block',
    'Bengaluru',
    'Karnataka',
    '560011',
    'IN',
    12.929892,
    77.583333,
    'Asia/Kolkata',
    '+918040003301',
    '{"mon":[["10:00","19:00"]],"tue":[["10:00","19:00"]],"wed":[["10:00","19:00"]],"thu":[["10:00","19:00"]],"fri":[["10:00","19:00"]],"sat":[["10:00","17:00"]]}'
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Staff Memberships & Role Assignments
INSERT INTO business_members (id, business_id, user_id, status, job_title, joined_at) VALUES
  ('d4918f84-0a0c-543b-beaa-f4d6ce5b4d64', 'b1000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'active', 'Medical Director', now()),
  ('e202b638-0892-5a38-843e-aecec141344e', 'b1000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'active', 'Clinic Manager',   now()),
  ('7527ce2d-b73a-5957-823f-0c8129c32835', 'b1000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'active', 'Front Desk Lead',  now()),
  ('df802ecc-cc0e-5364-9b4f-53e919817d23', 'b1000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'active', 'Senior Cardiologist', now()),
  ('e3efa7f3-d90e-52fd-a8d5-232cc7a2f6b6', 'b1000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000005', 'active', 'General Physician',   now()),
  ('d4e5dec0-327f-5566-9bf4-b0a35e402ade', 'b2000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'active', 'Founder',             now()),
  ('ee3dce54-8ed4-566f-82ed-f9d03b33a3cb', 'b3000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'active', 'Lead Dermatologist',  now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b1000000-0000-0000-0000-000000000001', 'd4918f84-0a0c-543b-beaa-f4d6ce5b4d64', r.id, NULL
FROM roles r WHERE r.business_id = 'b1000000-0000-0000-0000-000000000001' AND r.code = 'owner'
ON CONFLICT DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b1000000-0000-0000-0000-000000000001', 'e202b638-0892-5a38-843e-aecec141344e', r.id, '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe'
FROM roles r WHERE r.business_id = 'b1000000-0000-0000-0000-000000000001' AND r.code = 'manager'
ON CONFLICT DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b1000000-0000-0000-0000-000000000001', '7527ce2d-b73a-5957-823f-0c8129c32835', r.id, '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe'
FROM roles r WHERE r.business_id = 'b1000000-0000-0000-0000-000000000001' AND r.code = 'receptionist'
ON CONFLICT DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b1000000-0000-0000-0000-000000000001', 'df802ecc-cc0e-5364-9b4f-53e919817d23', r.id, '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe'
FROM roles r WHERE r.business_id = 'b1000000-0000-0000-0000-000000000001' AND r.code = 'provider'
ON CONFLICT DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b1000000-0000-0000-0000-000000000001', 'e3efa7f3-d90e-52fd-a8d5-232cc7a2f6b6', r.id, NULL
FROM roles r WHERE r.business_id = 'b1000000-0000-0000-0000-000000000001' AND r.code = 'provider'
ON CONFLICT DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b2000000-0000-0000-0000-000000000001', 'd4e5dec0-327f-5566-9bf4-b0a35e402ade', r.id, NULL
FROM roles r WHERE r.business_id = 'b2000000-0000-0000-0000-000000000001' AND r.code = 'owner'
ON CONFLICT DO NOTHING;

-- 5. Clinic Departments, Doctors, Services & Intake Form
INSERT INTO departments (id, business_id, branch_id, name, description) VALUES
  ('36306388-91df-5c1e-9b49-eaad709d7a2c', 'b1000000-0000-0000-0000-000000000001', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', 'Cardiology', 'Heart health, ECG & preventive cardiology'),
  ('9762848f-394f-5dc6-9de8-e3a5f2bfffae', 'b1000000-0000-0000-0000-000000000001', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', 'General Medicine', 'Primary care, fever & chronic disease management'),
  ('fac64dd2-8b14-5525-9d89-dbc3ed84bd6e', 'b1000000-0000-0000-0000-000000000001', '52bff66a-5c78-5d73-8b63-b0efa428e91b', 'General Medicine', 'Primary care consultations in Koramangala')
ON CONFLICT (id) DO NOTHING;

INSERT INTO provider_profiles (id, business_id, member_id, display_name, provider_type, specialization, qualifications, experience_years, bio, consultation_fee_minor, is_bookable, is_public, rating_avg, rating_count)
VALUES
  (
    '92436859-2a07-54a3-8230-74107808725c',
    'b1000000-0000-0000-0000-000000000001',
    'df802ecc-cc0e-5364-9b4f-53e919817d23',
    'Dr. Priya Sharma',
    'doctor',
    'Cardiology',
    ARRAY['MBBS','MD (Internal Medicine)','DM (Cardiology)'],
    12,
    'Preventive and clinical cardiologist focusing on hypertension, lipid disorders, and cardiac diagnostics.',
    80000,
    true,
    true,
    4.90,
    28
  ),
  (
    'd32fb2b9-0db6-58a7-ac96-9a955c959424',
    'b1000000-0000-0000-0000-000000000001',
    'e3efa7f3-d90e-52fd-a8d5-232cc7a2f6b6',
    'Dr. Arjun Mehta',
    'doctor',
    'General Medicine',
    ARRAY['MBBS','MD (General Medicine)'],
    8,
    'Family and internal medicine specialist handling acute illnesses, diabetes care, and preventive checkups.',
    50000,
    true,
    true,
    4.75,
    14
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO provider_branches (provider_id, branch_id, business_id, department_id) VALUES
  ('92436859-2a07-54a3-8230-74107808725c', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', 'b1000000-0000-0000-0000-000000000001', '36306388-91df-5c1e-9b49-eaad709d7a2c'),
  ('d32fb2b9-0db6-58a7-ac96-9a955c959424', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', 'b1000000-0000-0000-0000-000000000001', '9762848f-394f-5dc6-9de8-e3a5f2bfffae'),
  ('d32fb2b9-0db6-58a7-ac96-9a955c959424', '52bff66a-5c78-5d73-8b63-b0efa428e91b', 'b1000000-0000-0000-0000-000000000001', 'fac64dd2-8b14-5525-9d89-dbc3ed84bd6e')
ON CONFLICT DO NOTHING;

INSERT INTO service_categories (id, business_id, name, sort_order) VALUES
  ('d56a326b-f8cd-58e3-8476-6e18591b5675', 'b1000000-0000-0000-0000-000000000001', 'Specialist Consultations', 1),
  ('695f690c-786f-53c1-8f08-1398452fe4ad', 'b1000000-0000-0000-0000-000000000001', 'Primary Care', 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO services (id, business_id, category_id, kind, name, description, duration_minutes, buffer_before_minutes, buffer_after_minutes, price_minor, requires_online_payment, allow_pay_at_location, sort_order)
VALUES
  ('e9364843-b27b-5428-8c7e-d329504bd09d', 'b1000000-0000-0000-0000-000000000001', 'd56a326b-f8cd-58e3-8476-6e18591b5675', 'consultation', 'Cardiology Consultation', '30-minute specialist heart evaluation', 30, 0, 0, 80000, false, true, 1),
  ('782e6f24-0d59-5b81-b4ea-eb78383497bb', 'b1000000-0000-0000-0000-000000000001', '695f690c-786f-53c1-8f08-1398452fe4ad', 'consultation', 'General Consultation',    '15-minute general physician consultation', 15, 0, 0, 50000, false, true, 2),
  ('3f3f94bc-b44c-5d9f-bbcf-56ba018bf423', 'b1000000-0000-0000-0000-000000000001', '695f690c-786f-53c1-8f08-1398452fe4ad', 'consultation', 'Follow-up Review',        '15-minute follow-up report review', 15, 0, 0, 30000, false, true, 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO service_branches (service_id, branch_id, business_id) VALUES
  ('e9364843-b27b-5428-8c7e-d329504bd09d', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', 'b1000000-0000-0000-0000-000000000001'),
  ('782e6f24-0d59-5b81-b4ea-eb78383497bb', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', 'b1000000-0000-0000-0000-000000000001'),
  ('782e6f24-0d59-5b81-b4ea-eb78383497bb', '52bff66a-5c78-5d73-8b63-b0efa428e91b', 'b1000000-0000-0000-0000-000000000001'),
  ('3f3f94bc-b44c-5d9f-bbcf-56ba018bf423', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', 'b1000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

INSERT INTO provider_services (provider_id, service_id, business_id) VALUES
  ('92436859-2a07-54a3-8230-74107808725c', 'e9364843-b27b-5428-8c7e-d329504bd09d', 'b1000000-0000-0000-0000-000000000001'),
  ('92436859-2a07-54a3-8230-74107808725c', '3f3f94bc-b44c-5d9f-bbcf-56ba018bf423', 'b1000000-0000-0000-0000-000000000001'),
  ('d32fb2b9-0db6-58a7-ac96-9a955c959424', '782e6f24-0d59-5b81-b4ea-eb78383497bb', 'b1000000-0000-0000-0000-000000000001'),
  ('d32fb2b9-0db6-58a7-ac96-9a955c959424', '3f3f94bc-b44c-5d9f-bbcf-56ba018bf423', 'b1000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

-- Availability Rules (Mon-Sat for Dr. Priya at Indiranagar, Mon-Fri for Dr. Arjun)
INSERT INTO availability_rules (id, business_id, branch_id, provider_id, day_of_week, start_time, end_time, slot_minutes, walkin_reserved_slots)
SELECT
  gen_random_uuid(),
  'b1000000-0000-0000-0000-000000000001',
  '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe',
  '92436859-2a07-54a3-8230-74107808725c',
  d,
  t.start_t,
  t.end_t,
  30,
  1
FROM generate_series(1, 6) AS d
CROSS JOIN (VALUES ('09:00'::time, '13:00'::time), ('14:00'::time, '18:00'::time)) AS t(start_t, end_t)
ON CONFLICT DO NOTHING;

INSERT INTO availability_rules (id, business_id, branch_id, provider_id, day_of_week, start_time, end_time, slot_minutes, walkin_reserved_slots)
SELECT
  gen_random_uuid(),
  'b1000000-0000-0000-0000-000000000001',
  '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe',
  'd32fb2b9-0db6-58a7-ac96-9a955c959424',
  d,
  t.start_t,
  t.end_t,
  15,
  1
FROM generate_series(1, 5) AS d
CROSS JOIN (VALUES ('09:30'::time, '13:00'::time), ('14:30'::time, '18:30'::time)) AS t(start_t, end_t)
ON CONFLICT DO NOTHING;

INSERT INTO form_definitions (id, business_id, category_code, applies_to, schema) VALUES
  (
    'fd100000-0000-0000-0000-000000000001',
    NULL,
    'hospital',
    'appointment',
    '{"fields":[{"key":"reason_for_visit","label":"Reason for Visit","type":"textarea","required":true},{"key":"known_allergies","label":"Known Allergies (optional)","type":"text","required":false},{"key":"preferred_language","label":"Preferred Consultation Language","type":"select","options":["English","Hindi","Kannada","Tamil"],"required":false}]}'
  )
ON CONFLICT (id) DO NOTHING;

-- 6. Business Customers
INSERT INTO business_customers (id, business_id, user_id, full_name, phone, email, marketing_consent) VALUES
  ('bc100000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Rohan Kulkarni', '+919876543210', 'customer@turno.local', true),
  ('bc100000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Ananya Iyer',    '+919876543211', 'ananya@turno.local',   true),
  ('bc100000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000001', NULL,                                   'Suresh Babu',    '+919876500099', NULL,                   false)
ON CONFLICT (id) DO NOTHING;

-- 7. Today's Demo Queue Session & Entries for Dr. Priya Sharma
INSERT INTO queue_sessions (id, business_id, branch_id, department_id, provider_id, session_date, status, token_prefix, last_token_number, avg_service_minutes, walkin_capacity, delay_minutes)
VALUES
  (
    'eac76068-b7ab-5a6a-950f-5121752579f5',
    'b1000000-0000-0000-0000-000000000001',
    '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe',
    '36306388-91df-5c1e-9b49-eaad709d7a2c',
    '92436859-2a07-54a3-8230-74107808725c',
    (now() AT TIME ZONE 'Asia/Kolkata')::date,
    'open',
    'C',
    3,
    15,
    25,
    0
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO queue_entries (id, business_id, queue_session_id, token_number, token_label, business_customer_id, customer_user_id, entry_type, priority, priority_rank, status, effective_at, joined_at, service_started_at)
VALUES
  ('46338b62-e876-5c2d-9310-befeb79e3fe8', 'b1000000-0000-0000-0000-000000000001', 'eac76068-b7ab-5a6a-950f-5121752579f5', 1, 'C001', 'bc100000-0000-0000-0000-000000000003', NULL,                                   'walk_in', 'normal', 2, 'in_service', now() - interval '35 minutes', now() - interval '35 minutes', now() - interval '10 minutes'),
  ('d65c57b3-45a5-5cd5-a98c-fff25c5f905f', 'b1000000-0000-0000-0000-000000000001', 'eac76068-b7ab-5a6a-950f-5121752579f5', 2, 'C002', 'bc100000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'walk_in', 'normal', 2, 'waiting',    now() - interval '20 minutes', now() - interval '20 minutes', NULL),
  ('09f02748-fcb1-5be8-b865-6d83cd18b53b', 'b1000000-0000-0000-0000-000000000001', 'eac76068-b7ab-5a6a-950f-5121752579f5', 3, 'C003', 'bc100000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'walk_in', 'normal', 2, 'waiting',    now() - interval '10 minutes', now() - interval '10 minutes', NULL)
ON CONFLICT (id) DO NOTHING;

UPDATE queue_sessions
SET now_serving_entry_id = '46338b62-e876-5c2d-9310-befeb79e3fe8'
WHERE id = 'eac76068-b7ab-5a6a-950f-5121752579f5' AND now_serving_entry_id IS NULL;

INSERT INTO queue_token_credentials (id, business_id, queue_entry_id, token_hash, expires_at) VALUES
  ('328c7479-ce9b-5130-a76b-e640df4acc3e', 'b1000000-0000-0000-0000-000000000001', 'd65c57b3-45a5-5cd5-a98c-fff25c5f905f', decode('0912aea7c028c161968e7d967d46f0e6feb9a48ba7dba4a0dbf4bc0b66ea854c','hex'), now() + interval '24 hours'),
  ('be5c298c-3610-5e83-9cb8-28f5b0c37f4f', 'b1000000-0000-0000-0000-000000000001', '09f02748-fcb1-5be8-b865-6d83cd18b53b', decode('bf43f93305794e571ea066273260e1650f5a552486efd422b35a89d97a8e1734','hex'), now() + interval '24 hours')
ON CONFLICT (id) DO NOTHING;

-- 8. Sample Scheduled Appointments (tomorrow at 10:00 and 10:30 IST)
INSERT INTO appointments (id, business_id, branch_id, provider_id, service_id, business_customer_id, customer_user_id, booked_by_user_id, source, status, starts_at, ends_at, reason, price_minor, payment_status)
VALUES
  (
    '6b372a14-e8f3-5468-aecc-c8fd52f62aa9',
    'b1000000-0000-0000-0000-000000000001',
    '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe',
    '92436859-2a07-54a3-8230-74107808725c',
    'e9364843-b27b-5428-8c7e-d329504bd09d',
    'bc100000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000001',
    'online',
    'scheduled',
    (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '10:00') AT TIME ZONE 'Asia/Kolkata',
    (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '10:30') AT TIME ZONE 'Asia/Kolkata',
    'Annual cardiac screening and BP check',
    80000,
    'pay_at_location'
  ),
  (
    'ea930ff2-fb62-54a4-baca-fd64fce4751c',
    'b1000000-0000-0000-0000-000000000001',
    '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe',
    'd32fb2b9-0db6-58a7-ac96-9a955c959424',
    '782e6f24-0d59-5b81-b4ea-eb78383497bb',
    'bc100000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000002',
    'online',
    'scheduled',
    (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '11:00') AT TIME ZONE 'Asia/Kolkata',
    (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '11:15') AT TIME ZONE 'Asia/Kolkata',
    'Seasonal flu follow-up',
    50000,
    'pay_at_location'
  )
ON CONFLICT (id) DO NOTHING;

-- 9. Demo Gym Facilities & Membership Plans (IronPulse Fitness)
INSERT INTO facilities (id, business_id, branch_id, name, kind, capacity) VALUES
  ('fa200000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', 'Strength Zone', 'strength', 40),
  ('fa200000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', 'Cardio Deck',   'cardio',   30),
  ('fa200000-0000-0000-0000-000000000003', 'b2000000-0000-0000-0000-000000000001', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', 'Yoga Studio',   'yoga',     20)
ON CONFLICT (id) DO NOTHING;

INSERT INTO membership_plans (id, business_id, name, description, duration_unit, duration_count, price_minor, access_scope, branch_scope, start_rule, max_freeze_days, max_freeze_count, benefits, sort_order)
VALUES
  (
    '83d5ca77-e546-5113-a80d-bde5e10f75f4',
    'b2000000-0000-0000-0000-000000000001',
    'Monthly All-Access',
    'Full access to Strength Zone, Cardio Deck, and Yoga Studio for 1 month.',
    'month', 1, 199900, 'all_facilities', 'single_branch', 'on_purchase', 0, 0,
    '["Unlimited gym floor access","Locker & shower access","1 fitness assessment"]',
    1
  ),
  (
    '7474116a-3207-570c-a103-eba22d5d11f5',
    'b2000000-0000-0000-0000-000000000001',
    'Quarterly Pro',
    '3-month membership with freeze flexibility and 2 trainer check-ins.',
    'month', 3, 549900, 'all_facilities', 'single_branch', 'on_purchase', 14, 1,
    '["All-facility access","14 days membership freeze","2 personal training assessments"]',
    2
  ),
  (
    '2ae6d2ff-ada1-511d-969b-214115b13ca4',
    'b2000000-0000-0000-0000-000000000001',
    'Annual Elite',
    '12-month all-access membership with priority class booking and 30 freeze days.',
    'year', 1, 1799900, 'all_facilities', 'all_branches', 'on_purchase', 30, 3,
    '["All branches & facilities","30 days pause/freeze","4 PT sessions included"]',
    3
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO membership_plan_facilities (plan_id, facility_id, business_id) VALUES
  ('83d5ca77-e546-5113-a80d-bde5e10f75f4', 'fa200000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001'),
  ('83d5ca77-e546-5113-a80d-bde5e10f75f4', 'fa200000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001'),
  ('83d5ca77-e546-5113-a80d-bde5e10f75f4', 'fa200000-0000-0000-0000-000000000003', 'b2000000-0000-0000-0000-000000000001'),
  ('7474116a-3207-570c-a103-eba22d5d11f5', 'fa200000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001'),
  ('7474116a-3207-570c-a103-eba22d5d11f5', 'fa200000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001'),
  ('7474116a-3207-570c-a103-eba22d5d11f5', 'fa200000-0000-0000-0000-000000000003', 'b2000000-0000-0000-0000-000000000001'),
  ('2ae6d2ff-ada1-511d-969b-214115b13ca4', 'fa200000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001'),
  ('2ae6d2ff-ada1-511d-969b-214115b13ca4', 'fa200000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001'),
  ('2ae6d2ff-ada1-511d-969b-214115b13ca4', 'fa200000-0000-0000-0000-000000000003', 'b2000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

-- 10. Verified Reviews for Demo Clinic
INSERT INTO reviews (id, business_id, customer_user_id, provider_id, appointment_id, rating, comment, is_verified, status)
VALUES
  ('ac0199e8-6a85-5bab-b959-84cf31ed8de5', 'b1000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '92436859-2a07-54a3-8230-74107808725c', '6b372a14-e8f3-5468-aecc-c8fd52f62aa9', 5, 'Live QR queue saved me from sitting in the waiting room for 40 minutes.', true, 'published')
ON CONFLICT (id) DO NOTHING;

-- 11. Demo Salon & Beauty Parlour (Phase 3: Luxe Glow Salon & Studio)
INSERT INTO users (id, email, phone, full_name, status, email_verified_at, phone_verified_at) VALUES
  ('50000000-0000-0000-0000-000000000001', 'owner@luxeglow.local', '+919000000041', 'Neha Malhotra', 'active', now(), now()),
  ('50000000-0000-0000-0000-000000000002', 'meera@luxeglow.local', '+919000000042', 'Meera Kapoor',  'active', now(), now()),
  ('50000000-0000-0000-0000-000000000003', 'riya@luxeglow.local',  '+919000000043', 'Riya Sen',      'active', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_credentials (user_id, password_hash)
SELECT id, 'scrypt:turno-dev-salt-01:73d628ecc5413b71bc7644f3789d3efc2a49aa9fed0abafd1dbc403de729a96990241bdbbeddf8439716444bb5a364480fa0ae56685cac21ba0a947a0da0f803'
FROM users
WHERE id IN ('50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000003')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO businesses (id, category_code, slug, name, legal_name, tagline, description, brand, contact_email, contact_phone, status, approved_at, approved_by, owner_user_id, settings, rating_avg, rating_count)
VALUES
  (
    'b4000000-0000-0000-0000-000000000001',
    'salon',
    'luxe-glow',
    'Luxe Glow Salon & Studio',
    'Luxe Glow Beauty Studio Pvt Ltd',
    'Precision haircuts, botanical colour, and holistic skin care',
    'Full-service hair and skin studio supporting multi-service online bookings, room/chair scheduling, and walk-in queues.',
    '{"primaryColor":"#9d174d","accentColor":"#db2777","showReviews":true}',
    'studio@luxeglow.local',
    '+918040004400',
    'approved',
    now(),
    '00000000-0000-0000-0000-000000000001',
    '50000000-0000-0000-0000-000000000001',
    '{"workflowMode":"mixed","holdDurationMinutes":10,"cancellationWindowMinutes":120}',
    4.85,
    31
  )
ON CONFLICT (id) DO NOTHING;

SELECT app.clone_system_roles_for_business('b4000000-0000-0000-0000-000000000001');

INSERT INTO business_subscriptions (id, business_id, plan_code, status, current_period_start, current_period_end)
VALUES ('c381ff98-709e-5992-8a54-4bc07250f4df', 'b4000000-0000-0000-0000-000000000001', 'professional', 'active', now(), now() + interval '30 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO business_branches (id, business_id, name, slug, address_line1, city, state, postal_code, country_code, timezone, phone, operating_hours)
VALUES
  (
    '295629b2-6b36-5750-9607-41d92210195c',
    'b4000000-0000-0000-0000-000000000001',
    'Indiranagar Studio',
    'indiranagar',
    '12th Main Road, HAL 2nd Stage',
    'Bengaluru',
    'Karnataka',
    '560038',
    'IN',
    'Asia/Kolkata',
    '+918040004401',
    '{"tue":[["10:00","20:00"]],"wed":[["10:00","20:00"]],"thu":[["10:00","20:00"]],"fri":[["10:00","20:00"]],"sat":[["10:00","21:00"]],"sun":[["10:00","19:00"]]}'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO business_members (id, business_id, user_id, status, job_title, joined_at) VALUES
  ('987a35ee-e201-5adc-b211-65ff415b53ed', 'b4000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'active', 'Studio Owner',      now()),
  ('29bafa77-e7c8-5ca3-949e-ecc6ec6b9073', 'b4000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', 'active', 'Senior Stylist',    now()),
  ('8debd04f-1a29-57e9-90b2-837a17255df5', 'b4000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000003', 'active', 'Skin Specialist',   now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b4000000-0000-0000-0000-000000000001', '987a35ee-e201-5adc-b211-65ff415b53ed', r.id, NULL
FROM roles r WHERE r.business_id = 'b4000000-0000-0000-0000-000000000001' AND r.code = 'owner'
ON CONFLICT DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b4000000-0000-0000-0000-000000000001', '29bafa77-e7c8-5ca3-949e-ecc6ec6b9073', r.id, '295629b2-6b36-5750-9607-41d92210195c'
FROM roles r WHERE r.business_id = 'b4000000-0000-0000-0000-000000000001' AND r.code = 'provider'
ON CONFLICT DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b4000000-0000-0000-0000-000000000001', '8debd04f-1a29-57e9-90b2-837a17255df5', r.id, '295629b2-6b36-5750-9607-41d92210195c'
FROM roles r WHERE r.business_id = 'b4000000-0000-0000-0000-000000000001' AND r.code = 'provider'
ON CONFLICT DO NOTHING;

INSERT INTO provider_profiles (id, business_id, member_id, display_name, provider_type, specialization, experience_years, bio, is_bookable, is_public, rating_avg, rating_count) VALUES
  ('df94f477-67a3-5ba9-8450-e31dc503936a', 'b4000000-0000-0000-0000-000000000001', '29bafa77-e7c8-5ca3-949e-ecc6ec6b9073', 'Meera Kapoor', 'stylist',    'Haircuts, Balayage & Styling', 9, 'Creative director specializing in textured cuts and ammonia-free colour.', true, true, 4.90, 20),
  ('7439e647-1c3e-5d33-a1d6-1f9e57bea0f1', 'b4000000-0000-0000-0000-000000000001', '8debd04f-1a29-57e9-90b2-837a17255df5', 'Riya Sen',     'beautician', 'Facials & Bridal Aesthetics',  7, 'Certified dermal aesthetician for glow facials and skin rituals.', true, true, 4.80, 11)
ON CONFLICT (id) DO NOTHING;

INSERT INTO provider_branches (provider_id, branch_id, business_id) VALUES
  ('df94f477-67a3-5ba9-8450-e31dc503936a', '295629b2-6b36-5750-9607-41d92210195c', 'b4000000-0000-0000-0000-000000000001'),
  ('7439e647-1c3e-5d33-a1d6-1f9e57bea0f1', '295629b2-6b36-5750-9607-41d92210195c', 'b4000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

INSERT INTO service_categories (id, business_id, name, sort_order) VALUES
  ('4f361297-4d11-5b26-aac6-54c9eb9411c1', 'b4000000-0000-0000-0000-000000000001', 'Hair Studio',       1),
  ('f959e401-0f5c-5cef-bf0a-3a6fe5f7fb77', 'b4000000-0000-0000-0000-000000000001', 'Skin & Aesthetics', 2)
ON CONFLICT (id) DO NOTHING;

INSERT INTO services (id, business_id, category_id, kind, name, description, duration_minutes, buffer_before_minutes, buffer_after_minutes, price_minor, requires_online_payment, allow_pay_at_location, sort_order) VALUES
  ('31df64b1-18e2-5db7-9272-e4c403525b8d', 'b4000000-0000-0000-0000-000000000001', '4f361297-4d11-5b26-aac6-54c9eb9411c1', 'salon_service', 'Haircut & Blow-Dry',  '30-minute precision cut and styling', 30, 0, 5, 60000,  false, true, 1),
  ('58dbcfa3-9d6a-58eb-9012-60f35d7b2a0f', 'b4000000-0000-0000-0000-000000000001', '4f361297-4d11-5b26-aac6-54c9eb9411c1', 'salon_service', 'Hair Colour & Gloss', '60-minute botanical colour treatment', 60, 0, 10, 250000, false, true, 2),
  ('9f2106d3-e79e-5ddd-9744-f1770ac4e5bb', 'b4000000-0000-0000-0000-000000000001', '4f361297-4d11-5b26-aac6-54c9eb9411c1', 'salon_service', 'Beard Trim & Shape',  '15-minute grooming and hot towel', 15, 0, 0, 30000,  false, true, 3),
  ('0ec032ed-b2a2-52ec-9a56-0f7db7fdef88', 'b4000000-0000-0000-0000-000000000001', 'f959e401-0f5c-5cef-bf0a-3a6fe5f7fb77', 'salon_service', 'Radiance Facial',     '45-minute deep cleanse & hydration', 45, 5, 5, 150000, false, true, 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO provider_services (provider_id, service_id, business_id) VALUES
  ('df94f477-67a3-5ba9-8450-e31dc503936a', '31df64b1-18e2-5db7-9272-e4c403525b8d', 'b4000000-0000-0000-0000-000000000001'),
  ('df94f477-67a3-5ba9-8450-e31dc503936a', '58dbcfa3-9d6a-58eb-9012-60f35d7b2a0f', 'b4000000-0000-0000-0000-000000000001'),
  ('df94f477-67a3-5ba9-8450-e31dc503936a', '9f2106d3-e79e-5ddd-9744-f1770ac4e5bb', 'b4000000-0000-0000-0000-000000000001'),
  ('7439e647-1c3e-5d33-a1d6-1f9e57bea0f1', '0ec032ed-b2a2-52ec-9a56-0f7db7fdef88', 'b4000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

INSERT INTO resources (id, business_id, branch_id, name, resource_type) VALUES
  ('75358534-e02d-535b-a971-9d61c5217b72', 'b4000000-0000-0000-0000-000000000001', '295629b2-6b36-5750-9607-41d92210195c', 'Styling Chair 1', 'chair'),
  ('4ec09590-858e-58e5-b095-d987ea4a7525', 'b4000000-0000-0000-0000-000000000001', '295629b2-6b36-5750-9607-41d92210195c', 'Facial Room A',   'room')
ON CONFLICT (id) DO NOTHING;

INSERT INTO availability_rules (id, business_id, branch_id, provider_id, day_of_week, start_time, end_time, slot_minutes, walkin_reserved_slots)
SELECT gen_random_uuid(), 'b4000000-0000-0000-0000-000000000001', '295629b2-6b36-5750-9607-41d92210195c', p_id, d, '10:00'::time, '19:00'::time, 15, 0
FROM generate_series(2, 7) AS d
CROSS JOIN (VALUES ('df94f477-67a3-5ba9-8450-e31dc503936a'::uuid), ('7439e647-1c3e-5d33-a1d6-1f9e57bea0f1'::uuid)) AS p(p_id)
ON CONFLICT DO NOTHING;

INSERT INTO form_definitions (id, business_id, category_code, applies_to, schema) VALUES
  (
    'fd400000-0000-0000-0000-000000000001',
    NULL,
    'salon',
    'appointment',
    '{"fields":[{"key":"hair_or_skin_notes","label":"Hair/Skin Preferences or Sensitivities","type":"textarea","required":false},{"key":"preferred_stylist_gender","label":"Stylist Preference","type":"select","options":["No Preference","Female","Male"],"required":false}]}'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO coupons (id, business_id, code, discount_type, discount_value, max_discount_minor, min_order_minor, applies_to, max_redemptions, per_user_limit) VALUES
  ('ca6f17df-7e89-54b7-af10-a6cf2425a287', 'b4000000-0000-0000-0000-000000000001', 'WELCOME20', 'percent', 20, 50000, 50000, '{appointment}', 200, 1)
ON CONFLICT (id) DO NOTHING;

-- 12. Phase 4 Gym Trainer, PT Service & Group Class Session (IronPulse Fitness)
INSERT INTO users (id, email, phone, full_name, status, email_verified_at, phone_verified_at) VALUES
  ('30000000-0000-0000-0000-000000000002', 'vikram@ironpulse.local', '+919000000022', 'Vikram Singh', 'active', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_credentials (user_id, password_hash)
SELECT id, 'scrypt:turno-dev-salt-01:73d628ecc5413b71bc7644f3789d3efc2a49aa9fed0abafd1dbc403de729a96990241bdbbeddf8439716444bb5a364480fa0ae56685cac21ba0a947a0da0f803'
FROM users WHERE id = '30000000-0000-0000-0000-000000000002'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO business_members (id, business_id, user_id, status, job_title, joined_at) VALUES
  ('d7161100-485c-512e-80b0-02969a1a50ab', 'b2000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'active', 'Head Strength Coach', now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT 'b2000000-0000-0000-0000-000000000001', 'd7161100-485c-512e-80b0-02969a1a50ab', r.id, 'ecc3096a-48ea-5a3e-812b-82791e26a7ab'
FROM roles r WHERE r.business_id = 'b2000000-0000-0000-0000-000000000001' AND r.code = 'provider'
ON CONFLICT DO NOTHING;

INSERT INTO provider_profiles (id, business_id, member_id, display_name, provider_type, specialization, experience_years, bio, is_bookable, is_public, rating_avg, rating_count) VALUES
  ('4582900e-38a1-5260-8c46-2225a8273404', 'b2000000-0000-0000-0000-000000000001', 'd7161100-485c-512e-80b0-02969a1a50ab', 'Vikram Singh', 'trainer', 'Strength & Mobility Coaching', 10, 'CSCS certified strength and conditioning coach.', true, true, 4.90, 18)
ON CONFLICT (id) DO NOTHING;

INSERT INTO provider_branches (provider_id, branch_id, business_id) VALUES
  ('4582900e-38a1-5260-8c46-2225a8273404', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', 'b2000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

INSERT INTO services (id, business_id, kind, name, description, duration_minutes, price_minor, requires_online_payment, allow_pay_at_location, sort_order) VALUES
  ('0b9ed5ee-9bbb-5f51-b444-dd2e2418c7be', 'b2000000-0000-0000-0000-000000000001', 'pt_session', '1-on-1 Personal Training', '60-minute strength and mobility session', 60, 120000, false, true, 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO availability_rules (id, business_id, branch_id, provider_id, day_of_week, start_time, end_time, slot_minutes, walkin_reserved_slots)
SELECT gen_random_uuid(), 'b2000000-0000-0000-0000-000000000001', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', '4582900e-38a1-5260-8c46-2225a8273404', d, '06:00'::time, '11:00'::time, 60, 0
FROM generate_series(1, 6) AS d
ON CONFLICT DO NOTHING;

INSERT INTO class_sessions (id, business_id, branch_id, facility_id, trainer_provider_id, title, starts_at, ends_at, capacity, waitlist_capacity, status)
VALUES
  (
    '1f052323-7104-57b2-a82d-7f928aa48f16',
    'b2000000-0000-0000-0000-000000000001',
    'ecc3096a-48ea-5a3e-812b-82791e26a7ab',
    'fa200000-0000-0000-0000-000000000003',
    '4582900e-38a1-5260-8c46-2225a8273404',
    'Morning HIIT & Mobility',
    (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '07:00') AT TIME ZONE 'Asia/Kolkata',
    (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '08:00') AT TIME ZONE 'Asia/Kolkata',
    15,
    5,
    'scheduled'
  )
ON CONFLICT (id) DO NOTHING;

-- 13. Phase 5 Platform Expansion: Domains, Announcements & Support Tickets
INSERT INTO business_domains (id, business_id, host, kind, is_primary, verified_at, ssl_status) VALUES
  ('6f627635-f089-5da6-8868-07fdad4d7d59', 'b1000000-0000-0000-0000-000000000001', 'apollo-care.turno.local', 'platform_subdomain', true,  now(), 'active'),
  ('13dcf582-e4d4-5f4e-9f5a-7a6926d64f26', 'b1000000-0000-0000-0000-000000000001', 'booking.apollocare.local', 'custom',           false, now(), 'active'),
  ('b8a95785-3d18-5e96-b511-cabe8bb919b1', 'b4000000-0000-0000-0000-000000000001', 'luxe-glow.turno.local',   'platform_subdomain', true,  now(), 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO platform_settings (key, value) VALUES
  ('announcements', '[{"id":"ann_seed_1","title":"Welcome to Turno","body":"Clinics, salons, and gyms are now live on the unified platform.","audience":"all","publishedAt":"2026-12-08T00:00:00Z"}]'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO support_tickets (id, business_id, raised_by, category, subject, status, priority) VALUES
  ('85bc5705-989e-59c8-8bb4-5d62217bf0d8', 'b1000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'technical', 'Custom domain SSL provisioning check', 'open', 'normal')
ON CONFLICT (id) DO NOTHING;

INSERT INTO support_ticket_messages (id, ticket_id, author_id, body) VALUES
  ('494a2472-5326-5844-a24c-4dee514b9bcf', '85bc5705-989e-59c8-8bb4-5d62217bf0d8', '10000000-0000-0000-0000-000000000001', 'Please confirm our custom domain booking.apollocare.local DNS propagation status.')
ON CONFLICT (id) DO NOTHING;

COMMIT;
