-- =====================================================================
-- Turno Rich Showcase Seed Data (Idempotent)
-- Expands db/seed.sql across 15 approved businesses in 10 cities,
-- 3 pending + 1 rejected applications, clinics/salons/gyms, 7-day slots,
-- live today queues, recent & upcoming appointments, reviews, coupons,
-- payment orders/invoices, gym classes, announcements, and favourites.
-- =====================================================================

BEGIN;

-- 1. Additional Staff, Practitioners & Customer Accounts (password: Password123!)
INSERT INTO users (id, email, phone, full_name, status, email_verified_at, phone_verified_at) VALUES
  ('10000000-0000-0000-0000-000000000006', 'kavita@apollocare.local',       '+919000000016', 'Dr. Kavita Rao',        'active', now(), now()),
  ('10000000-0000-0000-0000-000000000007', 'owner@sahyadricare.local',     '+919000000101', 'Dr. Ramesh Naidu',      'active', now(), now()),
  ('10000000-0000-0000-0000-000000000008', 'divya@sahyadricare.local',     '+919000000102', 'Dr. Divya Reddy',       'active', now(), now()),
  ('10000000-0000-0000-0000-000000000009', 'suresh@sahyadricare.local',    '+919000000103', 'Dr. Suresh Menon',      'active', now(), now()),
  ('10000000-0000-0000-0000-000000000010', 'owner@riverviewdental.local',  '+919000000104', 'Dr. Srinivas Varma',    'active', now(), now()),
  ('10000000-0000-0000-0000-000000000011', 'lakshmi@riverviewdental.local','+919000000105', 'Dr. Lakshmi Prasad',    'active', now(), now()),
  ('10000000-0000-0000-0000-000000000012', 'owner@metroortho.local',       '+919000000106', 'Dr. Kabir Deshmukh',    'active', now(), now()),
  ('10000000-0000-0000-0000-000000000013', 'nisha@metroortho.local',       '+919000000107', 'Nisha Joshi',           'active', now(), now()),
  ('10000000-0000-0000-0000-000000000014', 'owner@pranafamily.local',      '+919000000108', 'Dr. Arvind Krishnan',   'active', now(), now()),
  ('10000000-0000-0000-0000-000000000015', 'deepa@pranafamily.local',      '+919000000109', 'Dr. Deepa Subramanian', 'active', now(), now()),
  ('50000000-0000-0000-0000-000000000004', 'owner@velvetscissors.local',   '+919000000201', 'Zara Qureshi',          'active', now(), now()),
  ('50000000-0000-0000-0000-000000000005', 'tara@velvetscissors.local',    '+919000000202', 'Tara Banerjee',         'active', now(), now()),
  ('50000000-0000-0000-0000-000000000006', 'owner@gentlemensatelier.local','+919000000203', 'Armaan Merchant',       'active', now(), now()),
  ('50000000-0000-0000-0000-000000000007', 'dev@gentlemensatelier.local',  '+919000000204', 'Dev Patel',             'active', now(), now()),
  ('50000000-0000-0000-0000-000000000008', 'owner@kaveristudio.local',     '+919000000205', 'Kaveri Natarajan',      'active', now(), now()),
  ('50000000-0000-0000-0000-000000000009', 'pooja@kaveristudio.local',     '+919000000206', 'Pooja Vyas',            'active', now(), now()),
  ('50000000-0000-0000-0000-000000000010', 'owner@aurahairbar.local',      '+919000000207', 'Sana Gill',             'active', now(), now()),
  ('50000000-0000-0000-0000-000000000011', 'isha@aurahairbar.local',       '+919000000208', 'Isha Kulkarni',         'active', now(), now()),
  ('30000000-0000-0000-0000-000000000003', 'anika@ironpulse.local',        '+919000000023', 'Anika Deshmukh',        'active', now(), now()),
  ('30000000-0000-0000-0000-000000000004', 'owner@titanstrength.local',    '+919000000301', 'Raghavendra Chauhan',   'active', now(), now()),
  ('30000000-0000-0000-0000-000000000005', 'kiran@titanstrength.local',    '+919000000302', 'Kiran Choudhary',       'active', now(), now()),
  ('30000000-0000-0000-0000-000000000006', 'owner@stillwateryoga.local',   '+919000000303', 'Maya Fernandes',        'active', now(), now()),
  ('30000000-0000-0000-0000-000000000007', 'neel@stillwateryoga.local',    '+919000000304', 'Neel Awasthi',          'active', now(), now()),
  ('30000000-0000-0000-0000-000000000008', 'owner@godavariathletic.local', '+919000000305', 'Praveen Raju',          'active', now(), now()),
  ('30000000-0000-0000-0000-000000000009', 'owner@velocityclub.local',     '+919000000306', 'Zubin Irani',           'active', now(), now()),
  ('20000000-0000-0000-0000-000000000003', 'karthik@turno.local',          '+919876543212', 'Karthik Nambiar',       'active', now(), now()),
  ('20000000-0000-0000-0000-000000000004', 'sneha.m@turno.local',          '+919876543213', 'Sneha Menon',           'active', now(), now()),
  ('20000000-0000-0000-0000-000000000005', 'aditya.s@turno.local',         '+919876543214', 'Aditya Saxena',         'active', now(), now()),
  ('40000000-0000-0000-0000-000000000002', 'owner@deccandiagnostics.local','+919000000401', 'Dr. Fareed Khan',       'active', now(), now()),
  ('40000000-0000-0000-0000-000000000003', 'owner@bloomnails.local',       '+919000000402', 'Roshni Gokhale',        'active', now(), now()),
  ('40000000-0000-0000-0000-000000000004', 'owner@apexboxing.local',       '+919000000403', 'Harshvardhan Gill',     'active', now(), now()),
  ('40000000-0000-0000-0000-000000000005', 'owner@quickfixclinic.local',   '+919000000404', 'Manoj Tiwari',          'active', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_credentials (user_id, password_hash)
SELECT id, 'scrypt:turno-dev-salt-01:73d628ecc5413b71bc7644f3789d3efc2a49aa9fed0abafd1dbc403de729a96990241bdbbeddf8439716444bb5a364480fa0ae56685cac21ba0a947a0da0f803'
FROM users
WHERE email LIKE '%.local'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO customer_dependents (id, user_id, full_name, relationship, date_of_birth, gender) VALUES
  ('21000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Meenakshi Kulkarni', 'Parent', '1962-09-08', 'female'),
  ('21000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'Diya Iyer',          'Child',  '2019-11-22', 'female')
ON CONFLICT (id) DO NOTHING;

-- 2. Enrich Existing Showcase Businesses & Add 12 Approved + 3 Pending + 1 Rejected
INSERT INTO businesses (
  id, category_code, slug, name, legal_name, tagline, description,
  logo_url, cover_url, brand, contact_email, contact_phone, status, approved_at, approved_by, owner_user_id, settings, rating_avg, rating_count, status_reason
) VALUES
  -- Clinics (4 new approved -> 5 total approved clinics)
  (
    'b1000000-0000-0000-0000-000000000002', 'hospital', 'sahyadri-care',
    'Sahyadri Heart & Multispeciality', 'Sahyadri Healthcare Pvt Ltd',
    'Cardiology, orthopedics & internal medicine with live token boards',
    'NABH-accredited outpatient centre in Hyderabad and Vijayawada with same-day digital appointments, diagnostics coordination, and live waitroom display boards.',
    NULL, '/images/hero-doctor.jpg',
    '{"primaryColor":"#0f766e","accentColor":"#0284c7","showReviews":true,"showDoctors":true}',
    'care@sahyadricare.local', '+914040001200', 'approved', now() - interval '22 days', '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000007',
    '{"waitlistPolicy":"offer_and_accept","waitlistOfferExpiryMinutes":10,"holdDurationMinutes":10,"cancellationWindowMinutes":120,"allowFamilyBookings":true,"allowGuestQueueWithoutAccount":true}',
    4.92, 118, NULL
  ),
  (
    'b1000000-0000-0000-0000-000000000003', 'hospital', 'riverview-dental',
    'Riverview Dental & Eye Centre', 'Riverview Specialty Care LLP',
    'Gentle family dentistry and precision eye care in Coastal Andhra',
    'Modern dental implantology, orthodontics, and ophthalmology clinic serving Rajamahendravaram and Visakhapatnam with zero waiting-room guesswork.',
    NULL, '/images/phone-specialist.jpg',
    '{"primaryColor":"#0369a1","accentColor":"#0ea5e9","showReviews":true,"showDoctors":true}',
    'hello@riverviewdental.local', '+918832400100', 'approved', now() - interval '12 days', '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000010',
    '{"waitlistPolicy":"offer_and_accept","holdDurationMinutes":10,"cancellationWindowMinutes":120,"allowFamilyBookings":true,"allowGuestQueueWithoutAccount":true}',
    4.86, 64, NULL
  ),
  (
    'b1000000-0000-0000-0000-000000000004', 'hospital', 'metro-ortho',
    'MetroOrtho & Physio Clinic', 'MetroOrtho Spine Care Pvt Ltd',
    'Sports orthopedics, joint rehab and posture physiotherapy',
    'Evidence-based orthopedic consultations and one-on-one sports rehabilitation in Bandra West and Powai.',
    NULL, '/images/hero-doctor.jpg',
    '{"primaryColor":"#1e3a8a","accentColor":"#2563eb","showReviews":true,"showDoctors":true}',
    'desk@metroortho.local', '+912240001300', 'approved', now() - interval '38 days', '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000012',
    '{"waitlistPolicy":"auto_allocate","holdDurationMinutes":10,"cancellationWindowMinutes":120,"allowFamilyBookings":true}',
    4.79, 89, NULL
  ),
  (
    'b1000000-0000-0000-0000-000000000005', 'hospital', 'prana-family',
    'Prana Pediatrics & Family Care', 'Prana Medical Associates',
    'Warm child & family healthcare with calm digital check-ins',
    'Pediatric wellness checks, vaccinations, and family physician consultations across Anna Nagar and Adyar, Chennai.',
    NULL, '/images/hero-doctor.jpg',
    '{"primaryColor":"#047857","accentColor":"#10b981","showReviews":true,"showDoctors":true}',
    'care@pranafamily.local', '+914440001400', 'approved', now() - interval '7 days', '00000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000014',
    '{"waitlistPolicy":"offer_and_accept","holdDurationMinutes":10,"allowFamilyBookings":true}',
    4.88, 53, NULL
  ),

  -- Salons & Beauty (4 new approved -> 5 total approved salons)
  (
    'b4000000-0000-0000-0000-000000000002', 'salon', 'velvet-scissors',
    'Velvet Scissors & Spa', 'Velvet Craft Beauty Pvt Ltd',
    'Editorial hair design, keratin rituals and calm spa rooms',
    'Boutique salon and wellness spa in Jubilee Hills and Gachibowli featuring bespoke cuts, dimensional colour, and dermal facials.',
    NULL, '/images/salon.webp',
    '{"primaryColor":"#9d174d","accentColor":"#e11d48","showReviews":true}',
    'book@velvetscissors.local', '+914040002100', 'approved', now() - interval '18 days', '00000000-0000-0000-0000-000000000001',
    '50000000-0000-0000-0000-000000000004',
    '{"workflowMode":"mixed","holdDurationMinutes":10,"cancellationWindowMinutes":120}',
    4.91, 146, NULL
  ),
  (
    'b4000000-0000-0000-0000-000000000003', 'salon', 'gentlemens-atelier',
    'The Gentlemen''s Atelier', 'Atelier Grooming Co LLP',
    'Precision barbering, hot-towel shaves & scalp therapy',
    'Sharp grooming lounge for haircuts, beard sculpting, and express walk-in chairs in Lower Parel and Bandra West.',
    NULL, '/images/salon.webp',
    '{"primaryColor":"#18181b","accentColor":"#d97706","showReviews":true}',
    'concierge@gentlemensatelier.local', '+912240002200', 'approved', now() - interval '31 days', '00000000-0000-0000-0000-000000000001',
    '50000000-0000-0000-0000-000000000006',
    '{"workflowMode":"mixed","holdDurationMinutes":10,"cancellationWindowMinutes":60}',
    4.84, 94, NULL
  ),
  (
    'b4000000-0000-0000-0000-000000000004', 'salon', 'kaveri-studio',
    'Kaveri Bridal & Skin Studio', 'Kaveri Aesthetics LLP',
    'Bridal artistry, botanical facials & nail care',
    'Trusted beauty, bridal makeup, and skin studio across Chennai T. Nagar and Vijayawada Labbipet.',
    NULL, '/images/salon.webp',
    '{"primaryColor":"#86198f","accentColor":"#c026d3","showReviews":true}',
    'studio@kaveristudio.local', '+914440002300', 'approved', now() - interval '9 days', '00000000-0000-0000-0000-000000000001',
    '50000000-0000-0000-0000-000000000008',
    '{"workflowMode":"appointment","holdDurationMinutes":10,"cancellationWindowMinutes":180}',
    4.89, 77, NULL
  ),
  (
    'b4000000-0000-0000-0000-000000000005', 'salon', 'aura-hair-bar',
    'Aura Botanical Hair Bar', 'Aura Clean Beauty Pvt Ltd',
    'Ammonia-free glosses, head spa & textured cuts',
    'Calm minimalist hair & scalp bar in Pune Koregaon Park and New Delhi Saket.',
    NULL, '/images/salon.webp',
    '{"primaryColor":"#3f6212","accentColor":"#65a30d","showReviews":true}',
    'hello@aurahairbar.local', '+912040002400', 'approved', now() - interval '5 days', '00000000-0000-0000-0000-000000000001',
    '50000000-0000-0000-0000-000000000010',
    '{"workflowMode":"mixed","holdDurationMinutes":10,"cancellationWindowMinutes":120}',
    4.76, 41, NULL
  ),

  -- Gyms & Fitness (4 new approved -> 5 total approved gyms)
  (
    'b2000000-0000-0000-0000-000000000002', 'gym', 'titan-strength',
    'Titan Strength & Conditioning', 'Titan Athletic Labs Pvt Ltd',
    'Competition racks, turf conditioning & coach-led classes',
    'Performance training facility in Gachibowli and Banjara Hills with QR floor access, strength coaching, and structured group classes.',
    NULL, '/images/hero-gym.jpg',
    '{"primaryColor":"#b45309","accentColor":"#f59e0b","showFacilities":true,"showPlans":true}',
    'team@titanstrength.local', '+914040003100', 'approved', now() - interval '15 days', '00000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000004',
    '{"allowFreeze":true,"maxFreezeDays":30}',
    4.93, 134, NULL
  ),
  (
    'b2000000-0000-0000-0000-000000000003', 'gym', 'stillwater-yoga',
    'Stillwater Yoga & Pilates', 'Stillwater Mindful Movement LLP',
    'Heated vinyasa, reformer pilates & breathwork sessions',
    'Daylit movement studio in Bandra West and Viman Nagar offering unlimited class passes, small-group reformer pilates, and mobility coaching.',
    NULL, '/images/hero-gym.jpg',
    '{"primaryColor":"#0f766e","accentColor":"#14b8a6","showFacilities":true,"showPlans":true}',
    'namaste@stillwateryoga.local', '+912240003200', 'approved', now() - interval '28 days', '00000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000006',
    '{"allowFreeze":true,"maxFreezeDays":21}',
    4.87, 82, NULL
  ),
  (
    'b2000000-0000-0000-0000-000000000004', 'gym', 'godavari-athletic',
    'Godavari Athletic & CrossFit Club', 'Godavari Fitness Enterprises',
    'Functional turf, Olympic lifting & coastal sunrise bootcamps',
    'High-energy athletic club serving Rajamahendravaram and Visakhapatnam with morning WODs, open gym passes, and personal training.',
    NULL, '/images/hero-gym.jpg',
    '{"primaryColor":"#c2410c","accentColor":"#fb923c","showFacilities":true,"showPlans":true}',
    'coach@godavariathletic.local', '+918914003300', 'approved', now() - interval '6 days', '00000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000008',
    '{"allowFreeze":true,"maxFreezeDays":30}',
    4.81, 47, NULL
  ),
  (
    'b2000000-0000-0000-0000-000000000005', 'gym', 'velocity-club',
    'Velocity Endurance & Recovery', 'Velocity Sports Science Pvt Ltd',
    'Zone-2 cardio lab, spin theatre & contrast recovery suites',
    'Endurance club in Delhi Hauz Khas and Kochi Edappally pairing heart-rate spin classes with recovery sauna passes.',
    NULL, '/images/hero-gym.jpg',
    '{"primaryColor":"#1d4ed8","accentColor":"#3b82f6","showFacilities":true,"showPlans":true}',
    'hello@velocityclub.local', '+911140003400', 'approved', now() - interval '41 days', '00000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000009',
    '{"allowFreeze":true,"maxFreezeDays":15}',
    4.74, 39, NULL
  ),

  -- Admin Review Queue Applications (3 pending_review + 1 rejected)
  (
    'b3000000-0000-0000-0000-000000000002', 'hospital', 'deccan-diagnostics',
    'Deccan Neuro & Diagnostics', 'Deccan Health Sciences Pvt Ltd',
    'Outpatient neurology, EEG & preventive screenings',
    'Pending verification multi-doctor clinic application in Somajiguda, Hyderabad.',
    NULL, NULL, '{"primaryColor":"#0f766e"}',
    'admin@deccandiagnostics.local', '+914040009100', 'pending_review', NULL, NULL,
    '40000000-0000-0000-0000-000000000002', '{"waitlistPolicy":"offer_and_accept"}', 0, 0, NULL
  ),
  (
    'b3000000-0000-0000-0000-000000000003', 'salon', 'bloom-nails',
    'Bloom Nail & Brow Atelier', 'Bloom Studio LLP',
    'Gel extensions, Russian manicures & brow lamination',
    'Pending verification boutique nail and brow bar in Baner, Pune.',
    NULL, NULL, '{"primaryColor":"#be185d"}',
    'hello@bloomnails.local', '+912040009200', 'pending_review', NULL, NULL,
    '40000000-0000-0000-0000-000000000003', '{"workflowMode":"appointment"}', 0, 0, NULL
  ),
  (
    'b3000000-0000-0000-0000-000000000004', 'gym', 'apex-boxing',
    'Apex Boxing & Conditioning', 'Apex Combat Fitness Pvt Ltd',
    'Heavy bag studio, footwork drills & strength training',
    'Pending verification boxing and conditioning club in Andheri West, Mumbai.',
    NULL, NULL, '{"primaryColor":"#dc2626"}',
    'ring@apexboxing.local', '+912240009300', 'pending_review', NULL, NULL,
    '40000000-0000-0000-0000-000000000004', '{"allowFreeze":true}', 0, 0, NULL
  ),
  (
    'b3000000-0000-0000-0000-000000000005', 'hospital', 'quickfix-clinic',
    'QuickFix Express Clinic', 'QuickFix Care Proprietorship',
    'Walk-in express urgent care',
    'Rejected pending resubmission of valid clinical establishment registration certificate.',
    NULL, NULL, '{"primaryColor":"#475569"}',
    'info@quickfixclinic.local', '+911140009400', 'rejected', NULL, NULL,
    '40000000-0000-0000-0000-000000000005', '{"waitlistPolicy":"auto_allocate"}', 0, 0,
    'Clinical establishment registration certificate scan was illegible and expired. Please upload a current state registration PDF.'
  )
ON CONFLICT (id) DO NOTHING;

-- Update cover images on the 3 base businesses from db/seed.sql if null
UPDATE businesses SET cover_url = '/images/hero-doctor.jpg' WHERE id = 'b1000000-0000-0000-0000-000000000001' AND cover_url IS NULL;
UPDATE businesses SET cover_url = '/images/hero-gym.jpg'    WHERE id = 'b2000000-0000-0000-0000-000000000001' AND cover_url IS NULL;
UPDATE businesses SET cover_url = '/images/salon.webp'      WHERE id = 'b4000000-0000-0000-0000-000000000001' AND cover_url IS NULL;

-- Clone system roles for every business above
SELECT app.clone_system_roles_for_business(id)
FROM businesses
WHERE id IN (
  'b1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000003',
  'b1000000-0000-0000-0000-000000000004','b1000000-0000-0000-0000-000000000005',
  'b4000000-0000-0000-0000-000000000002','b4000000-0000-0000-0000-000000000003',
  'b4000000-0000-0000-0000-000000000004','b4000000-0000-0000-0000-000000000005',
  'b2000000-0000-0000-0000-000000000002','b2000000-0000-0000-0000-000000000003',
  'b2000000-0000-0000-0000-000000000004','b2000000-0000-0000-0000-000000000005',
  'b3000000-0000-0000-0000-000000000002','b3000000-0000-0000-0000-000000000003',
  'b3000000-0000-0000-0000-000000000004','b3000000-0000-0000-0000-000000000005'
);

-- Subscriptions for approved businesses
INSERT INTO business_subscriptions (id, business_id, plan_code, status, current_period_start, current_period_end) VALUES
  ('55000000-0000-0000-0000-000000000102', 'b1000000-0000-0000-0000-000000000002', 'enterprise',   'active', now() - interval '22 days', now() + interval '8 days'),
  ('55000000-0000-0000-0000-000000000103', 'b1000000-0000-0000-0000-000000000003', 'professional', 'active', now() - interval '12 days', now() + interval '18 days'),
  ('55000000-0000-0000-0000-000000000104', 'b1000000-0000-0000-0000-000000000004', 'professional', 'active', now() - interval '10 days', now() + interval '20 days'),
  ('55000000-0000-0000-0000-000000000105', 'b1000000-0000-0000-0000-000000000005', 'starter',      'trialing', now() - interval '7 days', now() + interval '7 days'),
  ('55000000-0000-0000-0000-000000000202', 'b4000000-0000-0000-0000-000000000002', 'enterprise',   'active', now() - interval '18 days', now() + interval '12 days'),
  ('55000000-0000-0000-0000-000000000203', 'b4000000-0000-0000-0000-000000000003', 'professional', 'active', now() - interval '15 days', now() + interval '15 days'),
  ('55000000-0000-0000-0000-000000000204', 'b4000000-0000-0000-0000-000000000004', 'starter',      'active', now() - interval '9 days',  now() + interval '21 days'),
  ('55000000-0000-0000-0000-000000000205', 'b4000000-0000-0000-0000-000000000005', 'professional', 'trialing', now() - interval '5 days',  now() + interval '9 days'),
  ('55000000-0000-0000-0000-000000000302', 'b2000000-0000-0000-0000-000000000002', 'enterprise',   'active', now() - interval '15 days', now() + interval '15 days'),
  ('55000000-0000-0000-0000-000000000303', 'b2000000-0000-0000-0000-000000000003', 'professional', 'active', now() - interval '14 days', now() + interval '16 days'),
  ('55000000-0000-0000-0000-000000000304', 'b2000000-0000-0000-0000-000000000004', 'starter',      'active', now() - interval '6 days',  now() + interval '24 days'),
  ('55000000-0000-0000-0000-000000000305', 'b2000000-0000-0000-0000-000000000005', 'professional', 'active', now() - interval '20 days', now() + interval '10 days')
ON CONFLICT (id) DO NOTHING;

-- Verification documents for admin dashboard review
INSERT INTO verification_documents (id, business_id, doc_type, storage_path, status, notes, reviewed_by, reviewed_at) VALUES
  ('f70cace6-67f6-53ab-8a8c-a3cdfef21001', 'b3000000-0000-0000-0000-000000000002', 'registration',    '/uploads/verification/deccan-clinical-reg.pdf', 'pending', 'Telangana Clinical Establishments Registration', NULL, NULL),
  ('f70cace6-67f6-53ab-8a8c-a3cdfef21002', 'b3000000-0000-0000-0000-000000000002', 'gst_certificate', '/uploads/verification/deccan-gst.pdf',          'pending', 'GSTIN registration copy', NULL, NULL),
  ('f70cace6-67f6-53ab-8a8c-a3cdfef21003', 'b3000000-0000-0000-0000-000000000003', 'trade_license',   '/uploads/verification/bloom-pmc-license.pdf',   'pending', 'PMC Shop & Establishment License', NULL, NULL),
  ('f70cace6-67f6-53ab-8a8c-a3cdfef21004', 'b3000000-0000-0000-0000-000000000004', 'trade_license',   '/uploads/verification/apex-bmc-license.pdf',    'pending', 'BMC Health & Trade License', NULL, NULL),
  ('f70cace6-67f6-53ab-8a8c-a3cdfef21005', 'b3000000-0000-0000-0000-000000000005', 'registration',    '/uploads/verification/quickfix-expired.pdf',    'rejected','Document expired in 2024; illegible seal', '00000000-0000-0000-0000-000000000001', now() - interval '3 days')
ON CONFLICT (id) DO NOTHING;

-- 3. Branches Across 10 Cities
INSERT INTO business_branches (id, business_id, name, slug, address_line1, city, state, postal_code, country_code, latitude, longitude, timezone, phone, operating_hours) VALUES
  -- Apollo Care extra branch (Whitefield, Bengaluru)
  ('61000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', 'Whitefield Tech Park', 'whitefield', 'ITPL Main Road, Brookefield', 'Bengaluru', 'Karnataka', '560066', 'IN', 12.9698, 77.7499, 'Asia/Kolkata', '+918040001103',
   '{"mon":[["09:00","18:00"]],"tue":[["09:00","18:00"]],"wed":[["09:00","18:00"]],"thu":[["09:00","18:00"]],"fri":[["09:00","18:00"]],"sat":[["09:00","14:00"]],"sun":[["10:00","13:00"]]}'),
  -- Sahyadri Care (Hyderabad + Vijayawada)
  ('61000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', 'Banjara Hills Flagship', 'banjara-hills', 'Road No. 12, Banjara Hills', 'Hyderabad', 'Telangana', '500034', 'IN', 17.4126, 78.4398, 'Asia/Kolkata', '+914040001201',
   '{"mon":[["09:00","20:00"]],"tue":[["09:00","20:00"]],"wed":[["09:00","20:00"]],"thu":[["09:00","20:00"]],"fri":[["09:00","20:00"]],"sat":[["09:00","19:00"]],"sun":[["10:00","14:00"]]}'),
  ('61000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', 'Benz Circle Centre', 'benz-circle', 'MG Road, Near Benz Circle', 'Vijayawada', 'Andhra Pradesh', '520010', 'IN', 16.4971, 80.6540, 'Asia/Kolkata', '+918664001202',
   '{"mon":[["09:00","19:00"]],"tue":[["09:00","19:00"]],"wed":[["09:00","19:00"]],"thu":[["09:00","19:00"]],"fri":[["09:00","19:00"]],"sat":[["09:00","17:00"]],"sun":[["10:00","13:00"]]}'),
  -- Riverview Dental & Eye (Rajamahendravaram + Visakhapatnam)
  ('61000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', 'Danavaipeta Clinic', 'danavaipeta', 'Main Road, Danavaipeta Park Lane', 'Rajamahendravaram', 'Andhra Pradesh', '533103', 'IN', 17.0005, 81.7880, 'Asia/Kolkata', '+918832400101',
   '{"mon":[["09:30","20:00"]],"tue":[["09:30","20:00"]],"wed":[["09:30","20:00"]],"thu":[["09:30","20:00"]],"fri":[["09:30","20:00"]],"sat":[["09:30","19:00"]],"sun":[["10:00","14:00"]]}'),
  ('61000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', 'MVP Colony Wing', 'mvp-colony', 'Sector 4, MVP Double Road', 'Visakhapatnam', 'Andhra Pradesh', '530017', 'IN', 17.7413, 83.3340, 'Asia/Kolkata', '+918912400102',
   '{"mon":[["09:30","20:00"]],"tue":[["09:30","20:00"]],"wed":[["09:30","20:00"]],"thu":[["09:30","20:00"]],"fri":[["09:30","20:00"]],"sat":[["09:30","19:00"]]}'),
  -- MetroOrtho (Mumbai)
  ('61000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004', 'Bandra West Studio', 'bandra-west', '16th Road, Pali Hill', 'Mumbai', 'Maharashtra', '400050', 'IN', 19.0607, 72.8300, 'Asia/Kolkata', '+912240001301',
   '{"mon":[["09:00","20:00"]],"tue":[["09:00","20:00"]],"wed":[["09:00","20:00"]],"thu":[["09:00","20:00"]],"fri":[["09:00","20:00"]],"sat":[["09:00","18:00"]],"sun":[["10:00","14:00"]]}'),
  ('61000000-0000-0000-0000-000000000402', 'b1000000-0000-0000-0000-000000000004', 'Powai Hiranandani Wing', 'powai', 'Central Avenue, Hiranandani Gardens', 'Mumbai', 'Maharashtra', '400076', 'IN', 19.1197, 72.9051, 'Asia/Kolkata', '+912240001302',
   '{"mon":[["10:00","20:00"]],"tue":[["10:00","20:00"]],"wed":[["10:00","20:00"]],"thu":[["10:00","20:00"]],"fri":[["10:00","20:00"]],"sat":[["10:00","18:00"]]}'),
  -- Prana Family (Chennai)
  ('61000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005', 'Anna Nagar East', 'anna-nagar', '2nd Avenue, Anna Nagar', 'Chennai', 'Tamil Nadu', '600102', 'IN', 13.0850, 80.2101, 'Asia/Kolkata', '+914440001401',
   '{"mon":[["09:00","20:00"]],"tue":[["09:00","20:00"]],"wed":[["09:00","20:00"]],"thu":[["09:00","20:00"]],"fri":[["09:00","20:00"]],"sat":[["09:00","18:00"]],"sun":[["10:00","13:00"]]}'),

  -- Luxe Glow extra branch (Koramangala)
  ('61000000-0000-0000-0000-000000000601', 'b4000000-0000-0000-0000-000000000001', 'Koramangala 5th Block', 'koramangala', '60 Feet Road, 5th Block', 'Bengaluru', 'Karnataka', '560095', 'IN', 12.9345, 77.6197, 'Asia/Kolkata', '+918040004402',
   '{"mon":[["10:00","20:00"]],"tue":[["10:00","20:00"]],"wed":[["10:00","20:00"]],"thu":[["10:00","20:00"]],"fri":[["10:00","20:00"]],"sat":[["10:00","21:00"]],"sun":[["10:00","19:00"]]}'),
  -- Velvet Scissors (Hyderabad)
  ('61000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', 'Jubilee Hills Flagship', 'jubilee-hills', 'Road No. 36, Jubilee Hills', 'Hyderabad', 'Telangana', '500033', 'IN', 17.4319, 78.4090, 'Asia/Kolkata', '+914040002101',
   '{"mon":[["10:00","20:30"]],"tue":[["10:00","20:30"]],"wed":[["10:00","20:30"]],"thu":[["10:00","20:30"]],"fri":[["10:00","21:00"]],"sat":[["09:30","21:00"]],"sun":[["10:00","20:00"]]}'),
  -- The Gentlemen's Atelier (Mumbai)
  ('61000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', 'Lower Parel Flagship', 'lower-parel', 'High Street Phoenix Courtyard', 'Mumbai', 'Maharashtra', '400013', 'IN', 18.9949, 72.8245, 'Asia/Kolkata', '+912240002201',
   '{"mon":[["10:00","21:00"]],"tue":[["10:00","21:00"]],"wed":[["10:00","21:00"]],"thu":[["10:00","21:00"]],"fri":[["10:00","21:30"]],"sat":[["09:30","21:30"]],"sun":[["10:30","20:00"]]}'),
  -- Kaveri Studio (Chennai + Vijayawada)
  ('61000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004', 'T. Nagar Studio', 't-nagar', 'Khader Nawaz Khan Road', 'Chennai', 'Tamil Nadu', '600006', 'IN', 13.0604, 80.2500, 'Asia/Kolkata', '+914440002301',
   '{"mon":[["10:00","20:00"]],"tue":[["10:00","20:00"]],"wed":[["10:00","20:00"]],"thu":[["10:00","20:00"]],"fri":[["10:00","20:00"]],"sat":[["09:30","20:30"]],"sun":[["10:00","18:00"]]}'),
  ('61000000-0000-0000-0000-000000000902', 'b4000000-0000-0000-0000-000000000004', 'Labbipet Lounge', 'labbipet', 'PVPSIT Lane, Labbipet', 'Vijayawada', 'Andhra Pradesh', '520010', 'IN', 16.5010, 80.6480, 'Asia/Kolkata', '+918664002302',
   '{"mon":[["10:00","20:00"]],"tue":[["10:00","20:00"]],"wed":[["10:00","20:00"]],"thu":[["10:00","20:00"]],"fri":[["10:00","20:00"]],"sat":[["10:00","20:00"]],"sun":[["10:30","18:00"]]}'),
  -- Aura Botanical Hair Bar (Pune + Delhi)
  ('61000000-0000-0000-0000-000000001001', 'b4000000-0000-0000-0000-000000000005', 'Koregaon Park Bar', 'koregaon-park', 'Lane 7, Koregaon Park', 'Pune', 'Maharashtra', '411001', 'IN', 18.5362, 73.8940, 'Asia/Kolkata', '+912040002401',
   '{"mon":[["10:00","20:00"]],"tue":[["10:00","20:00"]],"wed":[["10:00","20:00"]],"thu":[["10:00","20:00"]],"fri":[["10:00","20:00"]],"sat":[["10:00","21:00"]],"sun":[["11:00","19:00"]]}'),
  ('61000000-0000-0000-0000-000000001002', 'b4000000-0000-0000-0000-000000000005', 'Saket Select Walk', 'saket', 'District Centre, Saket', 'New Delhi', 'Delhi', '110017', 'IN', 28.5285, 77.2190, 'Asia/Kolkata', '+911140002402',
   '{"mon":[["10:30","20:30"]],"tue":[["10:30","20:30"]],"wed":[["10:30","20:30"]],"thu":[["10:30","20:30"]],"fri":[["10:30","21:00"]],"sat":[["10:00","21:00"]],"sun":[["11:00","20:00"]]}'),

  -- Gyms
  ('61000000-0000-0000-0000-000000001101', 'b2000000-0000-0000-0000-000000000002', 'Gachibowli Arena', 'gachibowli', 'Financial District Boulevard', 'Hyderabad', 'Telangana', '500032', 'IN', 17.4239, 78.3480, 'Asia/Kolkata', '+914040003101',
   '{"mon":[["05:30","22:00"]],"tue":[["05:30","22:00"]],"wed":[["05:30","22:00"]],"thu":[["05:30","22:00"]],"fri":[["05:30","22:00"]],"sat":[["06:00","21:00"]],"sun":[["07:00","16:00"]]}'),
  ('61000000-0000-0000-0000-000000001201', 'b2000000-0000-0000-0000-000000000003', 'Pali Hill Loft', 'pali-hill', 'Union Park Road, Bandra West', 'Mumbai', 'Maharashtra', '400050', 'IN', 19.0660, 72.8280, 'Asia/Kolkata', '+912240003201',
   '{"mon":[["06:00","21:00"]],"tue":[["06:00","21:00"]],"wed":[["06:00","21:00"]],"thu":[["06:00","21:00"]],"fri":[["06:00","21:00"]],"sat":[["07:00","20:00"]],"sun":[["07:30","18:00"]]}'),
  ('61000000-0000-0000-0000-000000001202', 'b2000000-0000-0000-0000-000000000003', 'Viman Nagar Studio', 'viman-nagar', 'Datta Mandir Chowk, Viman Nagar', 'Pune', 'Maharashtra', '411014', 'IN', 18.5679, 73.9143, 'Asia/Kolkata', '+912040003202',
   '{"mon":[["06:30","21:00"]],"tue":[["06:30","21:00"]],"wed":[["06:30","21:00"]],"thu":[["06:30","21:00"]],"fri":[["06:30","21:00"]],"sat":[["07:00","19:00"]],"sun":[["08:00","14:00"]]}'),
  ('61000000-0000-0000-0000-000000001301', 'b2000000-0000-0000-0000-000000000004', 'Danavaipeta Performance Box', 'danavaipeta', 'Tilak Road, Danavaipeta', 'Rajamahendravaram', 'Andhra Pradesh', '533103', 'IN', 17.0050, 81.7920, 'Asia/Kolkata', '+918834003301',
   '{"mon":[["05:30","21:30"]],"tue":[["05:30","21:30"]],"wed":[["05:30","21:30"]],"thu":[["05:30","21:30"]],"fri":[["05:30","21:30"]],"sat":[["06:00","20:00"]],"sun":[["07:00","12:00"]]}'),
  ('61000000-0000-0000-0000-000000001302', 'b2000000-0000-0000-0000-000000000004', 'Siripuram Beach Box', 'siripuram', 'VIP Road, Siripuram', 'Visakhapatnam', 'Andhra Pradesh', '530003', 'IN', 17.7210, 83.3180, 'Asia/Kolkata', '+918914003302',
   '{"mon":[["05:30","21:30"]],"tue":[["05:30","21:30"]],"wed":[["05:30","21:30"]],"thu":[["05:30","21:30"]],"fri":[["05:30","21:30"]],"sat":[["06:00","20:00"]],"sun":[["07:00","12:00"]]}'),
  ('61000000-0000-0000-0000-000000001401', 'b2000000-0000-0000-0000-000000000005', 'Hauz Khas Lab', 'hauz-khas', 'Aurobindo Marg, Hauz Khas', 'New Delhi', 'Delhi', '110016', 'IN', 28.5494, 77.2001, 'Asia/Kolkata', '+911140003401',
   '{"mon":[["06:00","22:00"]],"tue":[["06:00","22:00"]],"wed":[["06:00","22:00"]],"thu":[["06:00","22:00"]],"fri":[["06:00","22:00"]],"sat":[["06:30","20:30"]],"sun":[["07:30","16:00"]]}'),
  ('61000000-0000-0000-0000-000000001402', 'b2000000-0000-0000-0000-000000000005', 'Edappally Club', 'edappally', 'NH Bypass, Edappally', 'Kochi', 'Kerala', '682024', 'IN', 10.0261, 76.3125, 'Asia/Kolkata', '+914844003402',
   '{"mon":[["06:00","21:30"]],"tue":[["06:00","21:30"]],"wed":[["06:00","21:30"]],"thu":[["06:00","21:30"]],"fri":[["06:00","21:30"]],"sat":[["06:30","20:00"]],"sun":[["07:30","14:00"]]}'),
  -- Pending app branches
  ('61000000-0000-0000-0000-000000009002', 'b3000000-0000-0000-0000-000000000002', 'Somajiguda Centre', 'somajiguda', 'Raj Bhavan Road, Somajiguda', 'Hyderabad', 'Telangana', '500082', 'IN', 17.4250, 78.4580, 'Asia/Kolkata', '+914040009101', '{}'),
  ('61000000-0000-0000-0000-000000009003', 'b3000000-0000-0000-0000-000000000003', 'Baner High Street', 'baner', 'Pan Card Club Road, Baner', 'Pune', 'Maharashtra', '411045', 'IN', 18.5590, 73.7868, 'Asia/Kolkata', '+912040009201', '{}'),
  ('61000000-0000-0000-0000-000000009004', 'b3000000-0000-0000-0000-000000000004', 'Andheri West Ring', 'andheri-west', 'Link Road, Andheri West', 'Mumbai', 'Maharashtra', '400053', 'IN', 19.1364, 72.8296, 'Asia/Kolkata', '+912240009301', '{}'),
  ('61000000-0000-0000-0000-000000009005', 'b3000000-0000-0000-0000-000000000005', 'Connaught Wing', 'connaught-place', 'Outer Circle, Connaught Place', 'New Delhi', 'Delhi', '110001', 'IN', 28.6315, 77.2167, 'Asia/Kolkata', '+911140009401', '{}')
ON CONFLICT (id) DO NOTHING;

-- Ensure Sunday works cleanly in operating_hours for Apollo Care Indiranagar + Luxe Glow Indiranagar
UPDATE business_branches
SET operating_hours = operating_hours || '{"sun":[["10:00","14:00"]]}'::jsonb
WHERE id = '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe' AND NOT (operating_hours ? 'sun');

UPDATE business_branches
SET operating_hours = operating_hours || '{"mon":[["10:00","20:00"]]}'::jsonb
WHERE id = '295629b2-6b36-5750-9607-41d92210195c' AND NOT (operating_hours ? 'mon');

-- 4. Staff Memberships & Role Assignments
INSERT INTO business_members (id, business_id, user_id, status, job_title, joined_at) VALUES
  ('62000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000006', 'active', 'Consultant Dermatologist', now()),
  ('62000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000007', 'active', 'Medical Director',         now()),
  ('62000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', 'active', 'Consultant Cardiologist',  now()),
  ('62000000-0000-0000-0000-000000000203', 'b1000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', 'active', 'Orthopedic Surgeon',       now()),
  ('62000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000010', 'active', 'Chief Implantologist',     now()),
  ('62000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000011', 'active', 'Senior Ophthalmologist',   now()),
  ('62000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000012', 'active', 'Orthopedic Specialist',    now()),
  ('62000000-0000-0000-0000-000000000402', 'b1000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000013', 'active', 'Lead Sports Physio',       now()),
  ('62000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000014', 'active', 'Senior Pediatrician',      now()),
  ('62000000-0000-0000-0000-000000000502', 'b1000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000015', 'active', 'Family Physician',         now()),
  ('62000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000004', 'active', 'Creative Director',        now()),
  ('62000000-0000-0000-0000-000000000702', 'b4000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000005', 'active', 'Master Colourist',         now()),
  ('62000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000006', 'active', 'Founder & Master Barber',  now()),
  ('62000000-0000-0000-0000-000000000802', 'b4000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000007', 'active', 'Senior Barber',            now()),
  ('62000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000008', 'active', 'Lead Bridal Artist',       now()),
  ('62000000-0000-0000-0000-000000000902', 'b4000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000009', 'active', 'Dermal Specialist',        now()),
  ('62000000-0000-0000-0000-000000001001', 'b4000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000010', 'active', 'Owner & Stylist',          now()),
  ('62000000-0000-0000-0000-000000001002', 'b4000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000011', 'active', 'Head Spa Therapist',       now()),
  ('62000000-0000-0000-0000-000000000151', 'b2000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'active', 'Yoga & Mobility Coach',    now()),
  ('62000000-0000-0000-0000-000000001101', 'b2000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000004', 'active', 'Head Performance Coach',   now()),
  ('62000000-0000-0000-0000-000000001102', 'b2000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000005', 'active', 'Conditioning Coach',       now()),
  ('62000000-0000-0000-0000-000000001201', 'b2000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000006', 'active', 'Lead Vinyasa Teacher',     now()),
  ('62000000-0000-0000-0000-000000001202', 'b2000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000007', 'active', 'Pilates Reformer Coach',   now()),
  ('62000000-0000-0000-0000-000000001301', 'b2000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000008', 'active', 'CrossFit Head Coach',      now()),
  ('62000000-0000-0000-0000-000000001401', 'b2000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000009', 'active', 'Endurance & Spin Coach',   now()),
  ('62000000-0000-0000-0000-000000009002', 'b3000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'active', 'Founder & Neurologist',    now()),
  ('62000000-0000-0000-0000-000000009003', 'b3000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000003', 'active', 'Studio Founder',           now()),
  ('62000000-0000-0000-0000-000000009004', 'b3000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000004', 'active', 'Head Coach',               now()),
  ('62000000-0000-0000-0000-000000009005', 'b3000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000005', 'active', 'Applicant',                now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT b.id, bm.id, r.id, NULL
FROM businesses b
JOIN business_members bm ON bm.business_id = b.id AND bm.user_id = b.owner_user_id
JOIN roles r ON r.business_id = b.id AND r.code = 'owner'
ON CONFLICT DO NOTHING;

INSERT INTO member_roles (business_id, member_id, role_id, branch_id)
SELECT bm.business_id, bm.id, r.id, NULL
FROM business_members bm
JOIN businesses b ON b.id = bm.business_id
JOIN roles r ON r.business_id = bm.business_id AND r.code = 'provider'
WHERE bm.user_id <> b.owner_user_id AND bm.id::text LIKE '62000000-%'
ON CONFLICT DO NOTHING;

-- 5. Departments (Clinics)
INSERT INTO departments (id, business_id, branch_id, name, description) VALUES
  ('63000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000101', 'Dermatology', 'Clinical skin, allergy & hair consultations'),
  ('63000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000201', 'Cardiology & ECG', 'Preventive heart screening, ECG & lipid clinic'),
  ('63000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000201', 'Orthopedics', 'Joint pain, sports injuries & spine consultation'),
  ('63000000-0000-0000-0000-000000000203', 'b1000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000202', 'Internal Medicine', 'Outpatient consultations & chronic care'),
  ('63000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000301', 'Dental Care', 'Cosmetic dentistry, root canal & cleanings'),
  ('63000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000301', 'Ophthalmology', 'Comprehensive eye exams & LASIK evaluations'),
  ('63000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004', '61000000-0000-0000-0000-000000000401', 'Sports Orthopedics & Physio', 'Injury evaluation & posture therapy'),
  ('63000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005', '61000000-0000-0000-0000-000000000501', 'Pediatrics & Family Care', 'Childhood immunizations & family consultations')
ON CONFLICT (id) DO NOTHING;

-- 6. Providers (Doctors, Stylists, Trainers)
INSERT INTO provider_profiles (id, business_id, member_id, display_name, provider_type, specialization, qualifications, experience_years, bio, consultation_fee_minor, is_bookable, is_public, rating_avg, rating_count) VALUES
  ('64000000-0000-0000-0000-000000000103', 'b1000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000101', 'Dr. Kavita Rao', 'doctor', 'Dermatology', ARRAY['MBBS','MD (Dermatology)'], 11, 'Clinical dermatologist treating acne, eczema, and preventive skin health.', 70000, true, true, 4.88, 36),
  ('64000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000202', 'Dr. Divya Reddy', 'doctor', 'Cardiology', ARRAY['MBBS','MD','DM (Cardiology)'], 14, 'Interventional & preventive cardiologist specializing in rhythm and hypertension management.', 90000, true, true, 4.95, 72),
  ('64000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000203', 'Dr. Suresh Menon', 'doctor', 'Orthopedics', ARRAY['MBBS','MS (Ortho)'], 13, 'Joint replacement & arthroscopy specialist serving Hyderabad and Vijayawada.', 75000, true, true, 4.89, 46),
  ('64000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '62000000-0000-0000-0000-000000000301', 'Dr. Srinivas Varma', 'doctor', 'Dental Care', ARRAY['BDS','MDS (Prosthodontics)'], 15, 'Specialist in painless root canals, dental implants, and smile design.', 40000, true, true, 4.90, 39),
  ('64000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', '62000000-0000-0000-0000-000000000302', 'Dr. Lakshmi Prasad', 'doctor', 'Ophthalmology', ARRAY['MBBS','MS (Ophthalmology)'], 10, 'Comprehensive eye screenings, pediatric vision, and cataract guidance.', 45000, true, true, 4.83, 25),
  ('64000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004', '62000000-0000-0000-0000-000000000401', 'Dr. Kabir Deshmukh', 'doctor', 'Orthopedics', ARRAY['MBBS','DNB (Ortho)'], 11, 'Sports ligament injuries, shoulder pain, and marathon runner assessments.', 95000, true, true, 4.82, 51),
  ('64000000-0000-0000-0000-000000000402', 'b1000000-0000-0000-0000-000000000004', '62000000-0000-0000-0000-000000000402', 'Nisha Joshi', 'doctor', 'Physiotherapy', ARRAY['BPT','MPT (Sports)'], 8, 'Manual therapy, dry needling, and ACL return-to-sport rehabilitation.', 65000, true, true, 4.77, 38),
  ('64000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005', '62000000-0000-0000-0000-000000000501', 'Dr. Arvind Krishnan', 'doctor', 'Pediatrics', ARRAY['MBBS','MD (Pediatrics)'], 16, 'Newborn care, childhood nutrition, and immunization consultations.', 60000, true, true, 4.91, 34),
  ('64000000-0000-0000-0000-000000000502', 'b1000000-0000-0000-0000-000000000005', '62000000-0000-0000-0000-000000000502', 'Dr. Deepa Subramanian', 'doctor', 'General Medicine', ARRAY['MBBS','MD (Family Medicine)'], 9, 'Preventive health checkups, thyroid care, and acute family medicine.', 50000, true, true, 4.84, 19),
  ('64000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000701', 'Zara Qureshi', 'stylist', 'Editorial Cuts & Keratin', ARRAY['Toni&Guy Academy'], 11, 'Signature precision layers and ammonia-free shine rituals.', NULL, true, true, 4.94, 88),
  ('64000000-0000-0000-0000-000000000702', 'b4000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000702', 'Tara Banerjee', 'beautician', 'Balayage & HydraFacials', ARRAY['CIDESCO Diploma'], 8, 'Custom hair colour blends and lymphatic facials.', NULL, true, true, 4.88, 58),
  ('64000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', '62000000-0000-0000-0000-000000000801', 'Armaan Merchant', 'stylist', 'Tailored Cuts & Hot-Towel Shaves', ARRAY['London School of Barbering'], 10, 'Classic scissor cuts, fade detailing, and traditional straight-razor rituals.', NULL, true, true, 4.86, 61),
  ('64000000-0000-0000-0000-000000000802', 'b4000000-0000-0000-0000-000000000003', '62000000-0000-0000-0000-000000000802', 'Dev Patel', 'stylist', 'Beard Sculpting & Scalp Care', '{}'::text[], 6, 'Modern skin fades and invigorating eucalyptus scalp treatments.', NULL, true, true, 4.81, 33),
  ('64000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004', '62000000-0000-0000-0000-000000000901', 'Kaveri Natarajan', 'beautician', 'Bridal Styling & Glow Facial', '{}'::text[], 12, 'Soft-focus bridal artistry and pre-event skin preparation.', NULL, true, true, 4.91, 49),
  ('64000000-0000-0000-0000-000000000902', 'b4000000-0000-0000-0000-000000000004', '62000000-0000-0000-0000-000000000902', 'Pooja Vyas', 'beautician', 'Nail Art & Dermal Care', '{}'::text[], 7, 'Gel overlay manicures and calming sensitive-skin peels.', NULL, true, true, 4.85, 28),
  ('64000000-0000-0000-0000-000000001001', 'b4000000-0000-0000-0000-000000000005', '62000000-0000-0000-0000-000000001001', 'Sana Gill', 'stylist', 'Curly Cuts & Glossing', '{}'::text[], 9, 'Curl-by-curl dry cutting and botanical moisture masks.', NULL, true, true, 4.80, 24),
  ('64000000-0000-0000-0000-000000001002', 'b4000000-0000-0000-0000-000000000005', '62000000-0000-0000-0000-000000001002', 'Isha Kulkarni', 'stylist', 'Japanese Head Spa', '{}'::text[], 6, 'Micro-mist scalp detoxification and tension-relief massage.', NULL, true, true, 4.72, 17),
  ('64000000-0000-0000-0000-000000000151', 'b2000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000151', 'Anika Deshmukh', 'trainer', 'Yoga & Breathwork', ARRAY['RYT-500'], 7, 'Ashtanga flow, thoracic mobility, and active recovery sessions.', NULL, true, true, 4.88, 22),
  ('64000000-0000-0000-0000-000000001101', 'b2000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000001101', 'Raghavendra Chauhan', 'trainer', 'Powerlifting & Barbell', ARRAY['CSCS'], 12, 'Barbell biomechanics, hypertrophy programming, and strength prep.', NULL, true, true, 4.95, 78),
  ('64000000-0000-0000-0000-000000001102', 'b2000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000001102', 'Kiran Choudhary', 'trainer', 'HIIT & Turf Conditioning', '{}'::text[], 8, 'Metabolic conditioning, sled work, and athletic endurance.', NULL, true, true, 4.89, 56),
  ('64000000-0000-0000-0000-000000001201', 'b2000000-0000-0000-0000-000000000003', '62000000-0000-0000-0000-000000001201', 'Maya Fernandes', 'trainer', 'Vinyasa Yoga', ARRAY['E-RYT 500'], 10, 'Breath-led sequences and mindful alignment for every level.', NULL, true, true, 4.90, 48),
  ('64000000-0000-0000-0000-000000001202', 'b2000000-0000-0000-0000-000000000003', '62000000-0000-0000-0000-000000001202', 'Neel Awasthi', 'trainer', 'Reformer Pilates', ARRAY['STOTT Pilates'], 7, 'Core stability, spinal decompression, and reformer strength.', NULL, true, true, 4.84, 34),
  ('64000000-0000-0000-0000-000000001301', 'b2000000-0000-0000-0000-000000000004', '62000000-0000-0000-0000-000000001301', 'Praveen Raju', 'trainer', 'CrossFit & Kettlebells', ARRAY['CF-L2'], 9, 'Olympic lifts, gymnastics skills, and coastal bootcamp coaching.', NULL, true, true, 4.82, 47),
  ('64000000-0000-0000-0000-000000001401', 'b2000000-0000-0000-0000-000000000005', '62000000-0000-0000-0000-000000001401', 'Zubin Irani', 'trainer', 'Endurance & Cycling', ARRAY['Ironman Certified'], 11, 'Threshold spin blocks, 10K pacing prep, and recovery coaching.', NULL, true, true, 4.75, 39)
ON CONFLICT (id) DO NOTHING;

INSERT INTO provider_branches (provider_id, branch_id, business_id, department_id) VALUES
  ('64000000-0000-0000-0000-000000000103', '61000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', '63000000-0000-0000-0000-000000000101'),
  ('d32fb2b9-0db6-58a7-ac96-9a955c959424', '61000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', NULL),
  ('64000000-0000-0000-0000-000000000201', '61000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '63000000-0000-0000-0000-000000000201'),
  ('64000000-0000-0000-0000-000000000202', '61000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '63000000-0000-0000-0000-000000000202'),
  ('64000000-0000-0000-0000-000000000202', '61000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '63000000-0000-0000-0000-000000000203'),
  ('64000000-0000-0000-0000-000000000301', '61000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '63000000-0000-0000-0000-000000000301'),
  ('64000000-0000-0000-0000-000000000301', '61000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', NULL),
  ('64000000-0000-0000-0000-000000000302', '61000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '63000000-0000-0000-0000-000000000302'),
  ('64000000-0000-0000-0000-000000000401', '61000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004', '63000000-0000-0000-0000-000000000401'),
  ('64000000-0000-0000-0000-000000000402', '61000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004', '63000000-0000-0000-0000-000000000401'),
  ('64000000-0000-0000-0000-000000000402', '61000000-0000-0000-0000-000000000402', 'b1000000-0000-0000-0000-000000000004', NULL),
  ('64000000-0000-0000-0000-000000000501', '61000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005', '63000000-0000-0000-0000-000000000501'),
  ('64000000-0000-0000-0000-000000000502', '61000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005', '63000000-0000-0000-0000-000000000501'),
  ('df94f477-67a3-5ba9-8450-e31dc503936a', '61000000-0000-0000-0000-000000000601', 'b4000000-0000-0000-0000-000000000001', NULL),
  ('64000000-0000-0000-0000-000000000701', '61000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', NULL),
  ('64000000-0000-0000-0000-000000000702', '61000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', NULL),
  ('64000000-0000-0000-0000-000000000801', '61000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', NULL),
  ('64000000-0000-0000-0000-000000000802', '61000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', NULL),
  ('64000000-0000-0000-0000-000000000901', '61000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004', NULL),
  ('64000000-0000-0000-0000-000000000902', '61000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004', NULL),
  ('64000000-0000-0000-0000-000000000902', '61000000-0000-0000-0000-000000000902', 'b4000000-0000-0000-0000-000000000004', NULL),
  ('64000000-0000-0000-0000-000000001001', '61000000-0000-0000-0000-000000001001', 'b4000000-0000-0000-0000-000000000005', NULL),
  ('64000000-0000-0000-0000-000000001002', '61000000-0000-0000-0000-000000001002', 'b4000000-0000-0000-0000-000000000005', NULL),
  ('64000000-0000-0000-0000-000000000151', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', 'b2000000-0000-0000-0000-000000000001', NULL),
  ('64000000-0000-0000-0000-000000001101', '61000000-0000-0000-0000-000000001101', 'b2000000-0000-0000-0000-000000000002', NULL),
  ('64000000-0000-0000-0000-000000001102', '61000000-0000-0000-0000-000000001101', 'b2000000-0000-0000-0000-000000000002', NULL),
  ('64000000-0000-0000-0000-000000001201', '61000000-0000-0000-0000-000000001201', 'b2000000-0000-0000-0000-000000000003', NULL),
  ('64000000-0000-0000-0000-000000001202', '61000000-0000-0000-0000-000000001202', 'b2000000-0000-0000-0000-000000000003', NULL),
  ('64000000-0000-0000-0000-000000001301', '61000000-0000-0000-0000-000000001301', 'b2000000-0000-0000-0000-000000000004', NULL),
  ('64000000-0000-0000-0000-000000001301', '61000000-0000-0000-0000-000000001302', 'b2000000-0000-0000-0000-000000000004', NULL),
  ('64000000-0000-0000-0000-000000001401', '61000000-0000-0000-0000-000000001401', 'b2000000-0000-0000-0000-000000000005', NULL),
  ('64000000-0000-0000-0000-000000001401', '61000000-0000-0000-0000-000000001402', 'b2000000-0000-0000-0000-000000000005', NULL)
ON CONFLICT DO NOTHING;

-- 7. Service Categories & Rich Services Catalog
INSERT INTO service_categories (id, business_id, name, sort_order) VALUES
  ('65000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', 'Skin & Wellness',      3),
  ('65000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', 'Heart & Diagnostics',  1),
  ('65000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', 'Orthopedics',          2),
  ('65000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', 'Dental Care',          1),
  ('65000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', 'Eye Care',             2),
  ('65000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004', 'Ortho & Rehab',        1),
  ('65000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005', 'Pediatrics',           1),
  ('65000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', 'Signature Hair',       1),
  ('65000000-0000-0000-0000-000000000702', 'b4000000-0000-0000-0000-000000000002', 'Spa & Skin Rituals',   2),
  ('65000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', 'Haircuts & Shaves',    1),
  ('65000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004', 'Bridal & Nail Bar',    1),
  ('65000000-0000-0000-0000-000000001001', 'b4000000-0000-0000-0000-000000000005', 'Cut, Colour & Head Spa', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO services (id, business_id, category_id, kind, name, description, duration_minutes, buffer_before_minutes, buffer_after_minutes, price_minor, requires_online_payment, allow_pay_at_location, sort_order) VALUES
  -- Apollo Care extra
  ('66000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000101', 'consultation', 'Dermatology Consultation', '20-minute skin and scalp diagnostic visit', 20, 0, 5, 70000, false, true, 4),
  ('66000000-0000-0000-0000-000000000102', 'b1000000-0000-0000-0000-000000000001', 'd56a326b-f8cd-58e3-8476-6e18591b5675', 'consultation', 'Preventive Heart Package', '45-minute cardiac evaluation + ECG review', 45, 0, 5, 149900, true, false, 5),

  -- Sahyadri Care
  ('66000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '65000000-0000-0000-0000-000000000201', 'consultation', 'Senior Cardiology Consult', '30-minute heart specialist visit', 30, 0, 5, 90000, false, true, 1),
  ('66000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '65000000-0000-0000-0000-000000000202', 'consultation', 'Orthopedic Evaluation',     '25-minute bone & joint assessment', 25, 0, 5, 75000, false, true, 2),
  ('66000000-0000-0000-0000-000000000203', 'b1000000-0000-0000-0000-000000000002', '65000000-0000-0000-0000-000000000201', 'consultation', 'Echo & Cardiac Screening',  '45-minute echo screening consultation', 45, 0, 5, 180000, true, false, 3),

  -- Riverview Dental & Eye
  ('66000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '65000000-0000-0000-0000-000000000301', 'consultation', 'Dental Checkup & Scaling',  '30-minute oral checkup & ultrasonic polish', 30, 0, 5, 45000, false, true, 1),
  ('66000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', '65000000-0000-0000-0000-000000000301', 'consultation', 'Dental Implant Consult',    '30-minute digital scan & implant plan', 30, 0, 5, 40000, false, true, 2),
  ('66000000-0000-0000-0000-000000000303', 'b1000000-0000-0000-0000-000000000003', '65000000-0000-0000-0000-000000000302', 'consultation', 'Comprehensive Eye Exam',    '25-minute refraction & retina check', 25, 0, 5, 45000, false, true, 3),

  -- MetroOrtho
  ('66000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004', '65000000-0000-0000-0000-000000000401', 'consultation', 'Sports Injury Consult',     '30-minute orthopedic review', 30, 0, 5, 95000, false, true, 1),
  ('66000000-0000-0000-0000-000000000402', 'b1000000-0000-0000-0000-000000000004', '65000000-0000-0000-0000-000000000401', 'consultation', 'Physiotherapy Session',     '45-minute guided manual therapy & mobility', 45, 0, 5, 65000, false, true, 2),

  -- Prana Family
  ('66000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005', '65000000-0000-0000-0000-000000000501', 'consultation', 'Pediatric Wellness Visit',  '20-minute growth & vaccination check', 20, 0, 5, 60000, false, true, 1),
  ('66000000-0000-0000-0000-000000000502', 'b1000000-0000-0000-0000-000000000005', '65000000-0000-0000-0000-000000000501', 'consultation', 'Family Care Consultation',  '20-minute general family health visit', 20, 0, 5, 50000, false, true, 2),

  -- Velvet Scissors & Spa
  ('66000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', '65000000-0000-0000-0000-000000000701', 'salon_service', 'Editorial Haircut & Style', '45-minute cut, wash & blowout', 45, 0, 5, 89900, false, true, 1),
  ('66000000-0000-0000-0000-000000000702', 'b4000000-0000-0000-0000-000000000002', '65000000-0000-0000-0000-000000000701', 'salon_service', 'Dimensional Balayage',      '90-minute hand-painted colour & bond repair', 90, 0, 10, 420000, true, false, 2),
  ('66000000-0000-0000-0000-000000000703', 'b4000000-0000-0000-0000-000000000002', '65000000-0000-0000-0000-000000000702', 'salon_service', 'Signature HydraFacial',     '60-minute deep exfoliation & cryo glow', 60, 5, 5, 240000, false, true, 3),

  -- The Gentlemen's Atelier
  ('66000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', '65000000-0000-0000-0000-000000000801', 'salon_service', 'Executive Haircut',         '30-minute scissor & clipper cut + rinse', 30, 0, 5, 59900, false, true, 1),
  ('66000000-0000-0000-0000-000000000802', 'b4000000-0000-0000-0000-000000000003', '65000000-0000-0000-0000-000000000801', 'salon_service', 'Hot-Towel Straight Shave',  '30-minute cedarwood lather & blade shave', 30, 0, 5, 45000, false, true, 2),
  ('66000000-0000-0000-0000-000000000803', 'b4000000-0000-0000-0000-000000000003', '65000000-0000-0000-0000-000000000801', 'salon_service', 'Cut, Beard & Charcoal Scrub','60-minute full grooming ritual', 60, 0, 5, 99900, false, true, 3),

  -- Kaveri Studio
  ('66000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004', '65000000-0000-0000-0000-000000000901', 'salon_service', 'Bridal Trial & Consultation','60-minute personalized skin & look trial', 60, 0, 10, 299900, false, true, 1),
  ('66000000-0000-0000-0000-000000000902', 'b4000000-0000-0000-0000-000000000004', '65000000-0000-0000-0000-000000000901', 'salon_service', 'Gel Manicure & Nail Art',   '45-minute cuticle care & BIAB gel finish', 45, 0, 5, 110000, false, true, 2),
  ('66000000-0000-0000-0000-000000000903', 'b4000000-0000-0000-0000-000000000004', '65000000-0000-0000-0000-000000000901', 'salon_service', 'Glass Skin Facial',         '45-minute enzyme peel & LED therapy', 45, 5, 5, 169900, false, true, 3),

  -- Aura Botanical Hair Bar
  ('66000000-0000-0000-0000-000000001001', 'b4000000-0000-0000-0000-000000000005', '65000000-0000-0000-0000-000000001001', 'salon_service', 'Curly Haircut & Diffusion', '45-minute dry shape + curl hydration', 45, 0, 5, 120000, false, true, 1),
  ('66000000-0000-0000-0000-000000001002', 'b4000000-0000-0000-0000-000000000005', '65000000-0000-0000-0000-000000001001', 'salon_service', '60-Min Japanese Head Spa',  '60-minute scalp camera check, mist & massage', 60, 0, 10, 220000, false, true, 2),

  -- Gym PT Services
  ('66000000-0000-0000-0000-000000001101', 'b2000000-0000-0000-0000-000000000002', NULL, 'pt_session', 'Barbell Biomechanics 1:1', '60-minute squat, bench & deadlift form coaching', 60, 0, 0, 140000, false, true, 1),
  ('66000000-0000-0000-0000-000000001201', 'b2000000-0000-0000-0000-000000000003', NULL, 'pt_session', 'Private Reformer Pilates', '50-minute studio reformer assessment', 50, 0, 10, 160000, false, true, 1),
  ('66000000-0000-0000-0000-000000001301', 'b2000000-0000-0000-0000-000000000004', NULL, 'pt_session', 'Olympic Lift Technique 1:1', '60-minute snatch & clean coaching', 60, 0, 0, 90000, false, true, 1),
  ('66000000-0000-0000-0000-000000001401', 'b2000000-0000-0000-0000-000000000005', NULL, 'pt_session', 'VO2 & Lactate Pacing Session', '60-minute endurance zone calibration', 60, 0, 0, 150000, false, true, 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO provider_services (provider_id, service_id, business_id) VALUES
  ('64000000-0000-0000-0000-000000000103', '66000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001'),
  ('92436859-2a07-54a3-8230-74107808725c', '66000000-0000-0000-0000-000000000102', 'b1000000-0000-0000-0000-000000000001'),
  ('64000000-0000-0000-0000-000000000201', '66000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002'),
  ('64000000-0000-0000-0000-000000000201', '66000000-0000-0000-0000-000000000203', 'b1000000-0000-0000-0000-000000000002'),
  ('64000000-0000-0000-0000-000000000202', '66000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002'),
  ('64000000-0000-0000-0000-000000000301', '66000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003'),
  ('64000000-0000-0000-0000-000000000301', '66000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003'),
  ('64000000-0000-0000-0000-000000000302', '66000000-0000-0000-0000-000000000303', 'b1000000-0000-0000-0000-000000000003'),
  ('64000000-0000-0000-0000-000000000401', '66000000-0000-0000-0000-000000000401', 'b1000000-0000-0000-0000-000000000004'),
  ('64000000-0000-0000-0000-000000000402', '66000000-0000-0000-0000-000000000402', 'b1000000-0000-0000-0000-000000000004'),
  ('64000000-0000-0000-0000-000000000501', '66000000-0000-0000-0000-000000000501', 'b1000000-0000-0000-0000-000000000005'),
  ('64000000-0000-0000-0000-000000000502', '66000000-0000-0000-0000-000000000502', 'b1000000-0000-0000-0000-000000000005'),
  ('64000000-0000-0000-0000-000000000701', '66000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002'),
  ('64000000-0000-0000-0000-000000000702', '66000000-0000-0000-0000-000000000702', 'b4000000-0000-0000-0000-000000000002'),
  ('64000000-0000-0000-0000-000000000702', '66000000-0000-0000-0000-000000000703', 'b4000000-0000-0000-0000-000000000002'),
  ('64000000-0000-0000-0000-000000000801', '66000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003'),
  ('64000000-0000-0000-0000-000000000801', '66000000-0000-0000-0000-000000000803', 'b4000000-0000-0000-0000-000000000003'),
  ('64000000-0000-0000-0000-000000000802', '66000000-0000-0000-0000-000000000802', 'b4000000-0000-0000-0000-000000000003'),
  ('64000000-0000-0000-0000-000000000802', '66000000-0000-0000-0000-000000000803', 'b4000000-0000-0000-0000-000000000003'),
  ('64000000-0000-0000-0000-000000000901', '66000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004'),
  ('64000000-0000-0000-0000-000000000902', '66000000-0000-0000-0000-000000000902', 'b4000000-0000-0000-0000-000000000004'),
  ('64000000-0000-0000-0000-000000000902', '66000000-0000-0000-0000-000000000903', 'b4000000-0000-0000-0000-000000000004'),
  ('64000000-0000-0000-0000-000000001001', '66000000-0000-0000-0000-000000001001', 'b4000000-0000-0000-0000-000000000005'),
  ('64000000-0000-0000-0000-000000001002', '66000000-0000-0000-0000-000000001002', 'b4000000-0000-0000-0000-000000000005'),
  ('64000000-0000-0000-0000-000000001101', '66000000-0000-0000-0000-000000001101', 'b2000000-0000-0000-0000-000000000002'),
  ('64000000-0000-0000-0000-000000001202', '66000000-0000-0000-0000-000000001201', 'b2000000-0000-0000-0000-000000000003'),
  ('64000000-0000-0000-0000-000000001301', '66000000-0000-0000-0000-000000001301', 'b2000000-0000-0000-0000-000000000004'),
  ('64000000-0000-0000-0000-000000001401', '66000000-0000-0000-0000-000000001401', 'b2000000-0000-0000-0000-000000000005')
ON CONFLICT DO NOTHING;

-- Full 7-day availability_rules (1=Mon .. 7=Sun) across all providers & branches so booking slots work every day!
INSERT INTO availability_rules (id, business_id, branch_id, provider_id, day_of_week, start_time, end_time, slot_minutes, walkin_reserved_slots)
SELECT
  gen_random_uuid(),
  pb.business_id,
  pb.branch_id,
  pb.provider_id,
  d,
  '09:30'::time,
  '19:00'::time,
  30,
  0
FROM provider_branches pb
JOIN businesses b ON b.id = pb.business_id AND b.status = 'approved'
CROSS JOIN generate_series(1, 7) AS d
WHERE NOT EXISTS (
  SELECT 1 FROM availability_rules ar
  WHERE ar.provider_id = pb.provider_id
    AND ar.branch_id = pb.branch_id
    AND ar.day_of_week = d
);

-- Salon resources
INSERT INTO resources (id, business_id, branch_id, name, resource_type) VALUES
  ('67000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000701', 'Colour Loft Chair 1', 'chair'),
  ('67000000-0000-0000-0000-000000000702', 'b4000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000701', 'Cryo Spa Suite',      'room'),
  ('67000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000801', 'Barber Chair Alpha',  'chair'),
  ('67000000-0000-0000-0000-000000000802', 'b4000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000801', 'Barber Chair Beta',   'chair')
ON CONFLICT (id) DO NOTHING;

-- 8. Gym Facilities, Plans & Upcoming Group Classes Across All 5 Gyms
INSERT INTO facilities (id, business_id, branch_id, name, kind, capacity) VALUES
  ('fa200000-0000-0000-0000-000000000201', 'b2000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000001101', 'Powerlifting Bay',   'strength', 50),
  ('fa200000-0000-0000-0000-000000000202', 'b2000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000001101', 'Sprint Turf Track',  'cardio',   35),
  ('fa200000-0000-0000-0000-000000000301', 'b2000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000001201', 'Heated Yoga Loft',   'yoga',     25),
  ('fa200000-0000-0000-0000-000000000302', 'b2000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000001202', 'Reformer Pilates',   'pilates',  16),
  ('fa200000-0000-0000-0000-000000000401', 'b2000000-0000-0000-0000-000000000004', '61000000-0000-0000-0000-000000001301', 'Functional WOD Box', 'crossfit', 30),
  ('fa200000-0000-0000-0000-000000000501', 'b2000000-0000-0000-0000-000000000005', '61000000-0000-0000-0000-000000001401', 'Indoor Spin Arena',  'cycling',  28),
  ('fa200000-0000-0000-0000-000000000502', 'b2000000-0000-0000-0000-000000000005', '61000000-0000-0000-0000-000000001401', 'Contrast Sauna',     'recovery', 12)
ON CONFLICT (id) DO NOTHING;

INSERT INTO membership_plans (id, business_id, name, description, duration_unit, duration_count, price_minor, access_scope, branch_scope, start_rule, max_freeze_days, max_freeze_count, benefits, sort_order) VALUES
  ('68000000-0000-0000-0000-000000000201', 'b2000000-0000-0000-0000-000000000002', '14-Day Strength Pass', 'Try Powerlifting Bay and Sprint Turf for two weeks.', 'day', 14, 149900, 'all_facilities', 'single_branch', 'on_purchase', 0, 0, '["Open rack access","1 form check"]', 1),
  ('68000000-0000-0000-0000-000000000202', 'b2000000-0000-0000-0000-000000000002', 'Monthly Titan Pro',   'Unlimited floor + Turf conditioning classes.',       'month', 1, 299900, 'all_facilities', 'all_branches', 'on_purchase', 7, 1, '["All classes included","7 freeze days"]', 2),
  ('68000000-0000-0000-0000-000000000301', 'b2000000-0000-0000-0000-000000000003', 'Monthly Mindful Pass','Unlimited vinyasa & breathwork sessions.',         'month', 1, 349900, 'all_facilities', 'all_branches', 'on_purchase', 7, 1, '["Mat & towel service","All studio branches"]', 1),
  ('68000000-0000-0000-0000-000000000302', 'b2000000-0000-0000-0000-000000000003', 'Quarterly Reformer',  'Unlimited yoga + reformer pilates for 3 months.',  'month', 3, 949900, 'all_facilities', 'all_branches', 'on_purchase', 21, 2, '["Reformer classes included","21 freeze days"]', 2),
  ('68000000-0000-0000-0000-000000000401', 'b2000000-0000-0000-0000-000000000004', 'Monthly Box Pass',    'Daily WODs + Open Gym across Rajahmundry & Vizag.','month', 1, 179900, 'all_facilities', 'all_branches', 'on_purchase', 7, 1, '["Both coastal boxes","Coach programming"]', 1),
  ('68000000-0000-0000-0000-000000000402', 'b2000000-0000-0000-0000-000000000004', 'Annual Athlete',      'Full year of CrossFit, lifting & recovery passes.','year',  1, 1599900,'all_facilities', 'all_branches', 'on_purchase', 30, 3, '["30 freeze days","Quarterly InBody scan"]', 2),
  ('68000000-0000-0000-0000-000000000501', 'b2000000-0000-0000-0000-000000000005', 'Monthly Endurance',   'Spin classes, running lab & contrast sauna access.','month', 1, 279900, 'all_facilities', 'all_branches', 'on_purchase', 10, 1, '["Sauna access","Heart-rate chest strap loan"]', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO class_sessions (id, business_id, branch_id, facility_id, trainer_provider_id, title, starts_at, ends_at, capacity, waitlist_capacity, status) VALUES
  ('69000000-0000-0000-0000-000000000102', 'b2000000-0000-0000-0000-000000000001', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', 'fa200000-0000-0000-0000-000000000003', '64000000-0000-0000-0000-000000000151', 'Sunset Vinyasa & Mobility', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '18:30') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '19:30') AT TIME ZONE 'Asia/Kolkata', 20, 5, 'scheduled'),
  ('69000000-0000-0000-0000-000000000103', 'b2000000-0000-0000-0000-000000000001', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', 'fa200000-0000-0000-0000-000000000001', '4582900e-38a1-5260-8c46-2225a8273404', 'Kettlebell & Core Circuit', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '07:30') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '08:30') AT TIME ZONE 'Asia/Kolkata', 18, 4, 'scheduled'),
  ('69000000-0000-0000-0000-000000000201', 'b2000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000001101', 'fa200000-0000-0000-0000-000000000201', '64000000-0000-0000-0000-000000001101', 'Barbell Strength Foundations', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '06:30') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '07:30') AT TIME ZONE 'Asia/Kolkata', 16, 4, 'scheduled'),
  ('69000000-0000-0000-0000-000000000202', 'b2000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000001101', 'fa200000-0000-0000-0000-000000000202', '64000000-0000-0000-0000-000000001102', 'Turf Sleds & Conditioning', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '18:00') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '19:00') AT TIME ZONE 'Asia/Kolkata', 20, 6, 'scheduled'),
  ('69000000-0000-0000-0000-000000000301', 'b2000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000001201', 'fa200000-0000-0000-0000-000000000301', '64000000-0000-0000-0000-000000001201', 'Candlelight Yin & Breathwork', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '19:00') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '20:00') AT TIME ZONE 'Asia/Kolkata', 24, 5, 'scheduled'),
  ('69000000-0000-0000-0000-000000000302', 'b2000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000001202', 'fa200000-0000-0000-0000-000000000302', '64000000-0000-0000-0000-000000001202', 'Reformer Core Alignment', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '08:00') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '09:00') AT TIME ZONE 'Asia/Kolkata', 12, 3, 'scheduled'),
  ('69000000-0000-0000-0000-000000000401', 'b2000000-0000-0000-0000-000000000004', '61000000-0000-0000-0000-000000001301', 'fa200000-0000-0000-0000-000000000401', '64000000-0000-0000-0000-000000001301', 'Godavari Sunrise Metcon', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '06:00') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '07:00') AT TIME ZONE 'Asia/Kolkata', 22, 5, 'scheduled'),
  ('69000000-0000-0000-0000-000000000501', 'b2000000-0000-0000-0000-000000000005', '61000000-0000-0000-0000-000000001401', 'fa200000-0000-0000-0000-000000000501', '64000000-0000-0000-0000-000000001401', 'Rhythm Peloton Intervals', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '07:00') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 1) + time '07:50') AT TIME ZONE 'Asia/Kolkata', 25, 4, 'scheduled')
ON CONFLICT (id) DO NOTHING;

-- 9. Business Customers Across Clinics/Salons
INSERT INTO business_customers (id, business_id, user_id, full_name, phone, email, marketing_consent) VALUES
  ('bc200000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Rohan Kulkarni',  '+919876543210', 'customer@turno.local', true),
  ('bc200000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'Karthik Nambiar', '+919876543212', 'karthik@turno.local',  true),
  ('bc200000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000002', NULL,                                   'Harika Prasad',   '+919876500111', NULL,                   false),
  ('bc300000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004', 'Sneha Menon',     '+919876543213', 'sneha.m@turno.local',  true),
  ('bc300000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000003', NULL,                                   'Vamsi Krishna',   '+919876500222', NULL,                   false),
  ('bc400000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Ananya Iyer',     '+919876543211', 'ananya@turno.local',   true),
  ('bc400000-0000-0000-0000-000000000002', 'b4000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', 'Aditya Saxena',   '+919876543214', 'aditya.s@turno.local', true),
  ('bc400000-0000-0000-0000-000000000003', 'b4000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000004', 'Sneha Menon',     '+919876543213', 'sneha.m@turno.local',  true),
  ('bc500000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000003', 'Karthik Nambiar', '+919876543212', 'karthik@turno.local',  true),
  ('bc600000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', 'Ananya Iyer',     '+919876543211', 'ananya@turno.local',   true),
  ('bc700000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000005', 'Aditya Saxena',   '+919876543214', 'aditya.s@turno.local', true),
  ('bc800000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Rohan Kulkarni',  '+919876543210', 'customer@turno.local', true),
  ('bc900000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'Karthik Nambiar', '+919876543212', 'karthik@turno.local',  true)
ON CONFLICT (id) DO NOTHING;

-- 10. Extra Live Today Queue Sessions (/waiting-room/[slug]/[branchSlug] & /q/[token])
-- Demo raw tokens:
--   demo-token-c002 (from seed.sql, Apollo Care Indiranagar)
--   demo-token-s102 (Sahyadri Care Banjara Hills Cardiology)
--   demo-token-r202 (Riverview Dental Danavaipeta)
--   demo-token-l302 (Luxe Glow Salon Indiranagar)
INSERT INTO queue_sessions (id, business_id, branch_id, department_id, provider_id, session_date, status, token_prefix, last_token_number, avg_service_minutes, walkin_capacity, delay_minutes)
VALUES
  ('71000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000201', '63000000-0000-0000-0000-000000000201', '64000000-0000-0000-0000-000000000201', (now() AT TIME ZONE 'Asia/Kolkata')::date, 'open', 'S', 4, 12, 30, 5),
  ('71000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000301', '63000000-0000-0000-0000-000000000301', '64000000-0000-0000-0000-000000000301', (now() AT TIME ZONE 'Asia/Kolkata')::date, 'open', 'R', 3, 15, 20, 0),
  ('71000000-0000-0000-0000-000000000401', 'b4000000-0000-0000-0000-000000000001', '295629b2-6b36-5750-9607-41d92210195c', NULL, 'df94f477-67a3-5ba9-8450-e31dc503936a', (now() AT TIME ZONE 'Asia/Kolkata')::date, 'open', 'L', 3, 20, 15, 0)
ON CONFLICT DO NOTHING;

INSERT INTO queue_entries (id, business_id, queue_session_id, token_number, token_label, business_customer_id, customer_user_id, entry_type, priority, priority_rank, status, effective_at, joined_at, service_started_at) VALUES
  -- Sahyadri queue
  ('72000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '71000000-0000-0000-0000-000000000201', 1, 'S001', 'bc200000-0000-0000-0000-000000000003', NULL, 'walk_in', 'normal', 2, 'in_service', now() - interval '28 minutes', now() - interval '28 minutes', now() - interval '7 minutes'),
  ('72000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '71000000-0000-0000-0000-000000000201', 2, 'S002', 'bc200000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'walk_in', 'priority', 1, 'waiting', now() - interval '18 minutes', now() - interval '18 minutes', NULL),
  ('72000000-0000-0000-0000-000000000203', 'b1000000-0000-0000-0000-000000000002', '71000000-0000-0000-0000-000000000201', 3, 'S003', 'bc200000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'walk_in', 'normal', 2, 'waiting', now() - interval '9 minutes',  now() - interval '9 minutes', NULL),
  -- Riverview Dental queue
  ('72000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '71000000-0000-0000-0000-000000000301', 1, 'R001', 'bc300000-0000-0000-0000-000000000002', NULL, 'walk_in', 'normal', 2, 'in_service', now() - interval '22 minutes', now() - interval '22 minutes', now() - interval '6 minutes'),
  ('72000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', '71000000-0000-0000-0000-000000000301', 2, 'R002', 'bc300000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', 'walk_in', 'normal', 2, 'waiting',    now() - interval '12 minutes', now() - interval '12 minutes', NULL),
  -- Luxe Glow walk-in queue
  ('72000000-0000-0000-0000-000000000401', 'b4000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000401', 1, 'L001', 'bc400000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005', 'walk_in', 'normal', 2, 'in_service', now() - interval '25 minutes', now() - interval '25 minutes', now() - interval '10 minutes'),
  ('72000000-0000-0000-0000-000000000402', 'b4000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000401', 2, 'L002', 'bc400000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'walk_in', 'normal', 2, 'waiting',    now() - interval '14 minutes', now() - interval '14 minutes', NULL)
ON CONFLICT (id) DO NOTHING;

UPDATE queue_sessions SET now_serving_entry_id = '72000000-0000-0000-0000-000000000201' WHERE id = '71000000-0000-0000-0000-000000000201' AND now_serving_entry_id IS NULL;
UPDATE queue_sessions SET now_serving_entry_id = '72000000-0000-0000-0000-000000000301' WHERE id = '71000000-0000-0000-0000-000000000301' AND now_serving_entry_id IS NULL;
UPDATE queue_sessions SET now_serving_entry_id = '72000000-0000-0000-0000-000000000401' WHERE id = '71000000-0000-0000-0000-000000000401' AND now_serving_entry_id IS NULL;

INSERT INTO queue_token_credentials (id, business_id, queue_entry_id, token_hash, expires_at) VALUES
  ('73000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000202', decode('51e7b5b81709d5266155cc52b99346b5849581bce4d20ea070578467d91cdc20','hex'), now() + interval '48 hours'),
  ('73000000-0000-0000-0000-000000000302', 'b1000000-0000-0000-0000-000000000003', '72000000-0000-0000-0000-000000000302', decode('a96ac44532b155d6c49fd074dc1729505c0132b67f5301b7fdbc8e2a1e3a6f64','hex'), now() + interval '48 hours'),
  ('73000000-0000-0000-0000-000000000402', 'b4000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000402', decode('25ecc78ee90e740df804930c0bd82d6665af0ef408f8e346128561b5dcb90c56','hex'), now() + interval '48 hours')
ON CONFLICT (id) DO NOTHING;

-- Refresh seed.sql token expiry so demo-token-c002 never expires
UPDATE queue_token_credentials SET expires_at = now() + interval '48 hours' WHERE id IN ('328c7479-ce9b-5130-a76b-e640df4acc3e','be5c298c-3610-5e83-9cb8-28f5b0c37f4f');

-- 11. Coupons Across Verticals
INSERT INTO coupons (id, business_id, code, discount_type, discount_value, max_discount_minor, min_order_minor, applies_to, max_redemptions, per_user_limit, redeemed_count) VALUES
  ('74000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', 'HEALTH10',  'percent', 10, 30000, 40000, '{appointment}', 500, 2, 14),
  ('74000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', 'HEART200',  'fixed',   20000, NULL, 70000, '{appointment}', 300, 1, 9),
  ('74000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', 'GLOW15',    'percent', 15, 60000, 50000, '{appointment}', 400, 2, 27),
  ('74000000-0000-0000-0000-000000000901', 'b4000000-0000-0000-0000-000000000004', 'FESTIVE20', 'percent', 20, 80000, 90000, '{appointment}', 250, 1, 11),
  ('74000000-0000-0000-0000-000000000301', 'b2000000-0000-0000-0000-000000000001', 'FIT250',    'fixed',   25000, NULL, 150000, '{membership,appointment}', 300, 1, 18)
ON CONFLICT (id) DO NOTHING;

-- 12. Appointments (Recent completed visits for Trending & Reviews + Upcoming visits for Customers)
INSERT INTO appointments (id, business_id, branch_id, provider_id, service_id, business_customer_id, customer_user_id, booked_by_user_id, source, status, starts_at, ends_at, reason, price_minor, payment_status, checked_in_at, started_at, completed_at) VALUES
  -- Completed in the last 6 days (populates Trending on Explore & Landing + backs verified Reviews!)
  ('75000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', '92436859-2a07-54a3-8230-74107808725c', 'e9364843-b27b-5428-8c7e-d329504bd09d', 'bc100000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'online', 'completed', now() - interval '2 days', now() - interval '2 days' + interval '30 minutes', 'Preventive heart screening', 80000, 'paid', now() - interval '2 days', now() - interval '2 days', now() - interval '2 days' + interval '28 minutes'),
  ('75000000-0000-0000-0000-000000000102', 'b1000000-0000-0000-0000-000000000001', '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe', 'd32fb2b9-0db6-58a7-ac96-9a955c959424', '782e6f24-0d59-5b81-b4ea-eb78383497bb', 'bc100000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'online', 'completed', now() - interval '3 days', now() - interval '3 days' + interval '15 minutes', 'Annual blood work review', 50000, 'paid', now() - interval '3 days', now() - interval '3 days', now() - interval '3 days' + interval '15 minutes'),
  ('75000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000201', '64000000-0000-0000-0000-000000000201', '66000000-0000-0000-0000-000000000201', 'bc200000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'online', 'completed', now() - interval '1 day',  now() - interval '1 day' + interval '30 minutes',  'ECG & Blood Pressure follow-up', 90000, 'paid', now() - interval '1 day',  now() - interval '1 day',  now() - interval '1 day' + interval '30 minutes'),
  ('75000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000201', '64000000-0000-0000-0000-000000000202', '66000000-0000-0000-0000-000000000202', 'bc200000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 'online', 'completed', now() - interval '4 days', now() - interval '4 days' + interval '25 minutes', 'Knee pain mobility consult', 75000, 'paid', now() - interval '4 days', now() - interval '4 days', now() - interval '4 days' + interval '25 minutes'),
  ('75000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000301', '64000000-0000-0000-0000-000000000301', '66000000-0000-0000-0000-000000000301', 'bc300000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000004', 'online', 'completed', now() - interval '2 days', now() - interval '2 days' + interval '30 minutes', 'Routine dental scaling', 45000, 'paid', now() - interval '2 days', now() - interval '2 days', now() - interval '2 days' + interval '28 minutes'),
  ('75000000-0000-0000-0000-000000000401', 'b4000000-0000-0000-0000-000000000001', '295629b2-6b36-5750-9607-41d92210195c', 'df94f477-67a3-5ba9-8450-e31dc503936a', '31df64b1-18e2-5db7-9272-e4c403525b8d', 'bc400000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'online', 'completed', now() - interval '1 day',  now() - interval '1 day' + interval '30 minutes',  'Layered cut & blow-dry', 60000, 'paid', now() - interval '1 day',  now() - interval '1 day',  now() - interval '1 day' + interval '30 minutes'),
  ('75000000-0000-0000-0000-000000000402', 'b4000000-0000-0000-0000-000000000001', '295629b2-6b36-5750-9607-41d92210195c', '7439e647-1c3e-5d33-a1d6-1f9e57bea0f1', '0ec032ed-b2a2-52ec-9a56-0f7db7fdef88', 'bc400000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000005', 'online', 'completed', now() - interval '3 days', now() - interval '3 days' + interval '45 minutes', 'Pre-event glow facial', 150000, 'paid', now() - interval '3 days', now() - interval '3 days', now() - interval '3 days' + interval '45 minutes'),
  ('75000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000701', '64000000-0000-0000-0000-000000000701', '66000000-0000-0000-0000-000000000701', 'bc400000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000004', 'online', 'completed', now() - interval '2 days', now() - interval '2 days' + interval '45 minutes', 'Precision layers', 89900, 'paid', now() - interval '2 days', now() - interval '2 days', now() - interval '2 days' + interval '45 minutes'),
  ('75000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000801', '64000000-0000-0000-0000-000000000801', '66000000-0000-0000-0000-000000000801', 'bc700000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000005', 'online', 'completed', now() - interval '1 day',  now() - interval '1 day' + interval '30 minutes',  'Executive taper cut', 59900, 'paid', now() - interval '1 day',  now() - interval '1 day',  now() - interval '1 day' + interval '30 minutes'),
  ('75000000-0000-0000-0000-000000000901', 'b2000000-0000-0000-0000-000000000001', 'ecc3096a-48ea-5a3e-812b-82791e26a7ab', '4582900e-38a1-5260-8c46-2225a8273404', '0b9ed5ee-9bbb-5f51-b444-dd2e2418c7be', 'bc800000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'online', 'completed', now() - interval '2 days', now() - interval '2 days' + interval '60 minutes', 'Deadlift & squat form check', 120000, 'paid', now() - interval '2 days', now() - interval '2 days', now() - interval '2 days' + interval '60 minutes'),
  ('75000000-0000-0000-0000-000000000902', 'b2000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000001101', '64000000-0000-0000-0000-000000001101', '66000000-0000-0000-0000-000000001101', 'bc900000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 'online', 'completed', now() - interval '3 days', now() - interval '3 days' + interval '60 minutes', 'Strength baseline 1:1', 140000, 'paid', now() - interval '3 days', now() - interval '3 days', now() - interval '3 days' + interval '60 minutes'),

  -- Future scheduled visits (non-overlapping times per provider!)
  ('75000000-0000-0000-0000-000000000951', 'b4000000-0000-0000-0000-000000000001', '295629b2-6b36-5750-9607-41d92210195c', 'df94f477-67a3-5ba9-8450-e31dc503936a', '31df64b1-18e2-5db7-9272-e4c403525b8d', 'bc400000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'online', 'scheduled', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '15:00') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '15:30') AT TIME ZONE 'Asia/Kolkata', 'Haircut & styling session', 60000, 'pay_at_location', NULL, NULL, NULL),
  ('75000000-0000-0000-0000-000000000952', 'b1000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000301', '64000000-0000-0000-0000-000000000301', '66000000-0000-0000-0000-000000000301', 'bc300000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000004', 'online', 'scheduled', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '11:00') AT TIME ZONE 'Asia/Kolkata', (((now() AT TIME ZONE 'Asia/Kolkata')::date + 2) + time '11:30') AT TIME ZONE 'Asia/Kolkata', '6-month dental follow-up', 45000, 'pay_at_location', NULL, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- 13. Verified Customer Reviews & Business Responses
INSERT INTO reviews (id, business_id, customer_user_id, provider_id, appointment_id, rating, comment, is_verified, status, business_response, responded_at) VALUES
  ('76000000-0000-0000-0000-000000000102', 'b1000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '92436859-2a07-54a3-8230-74107808725c', '75000000-0000-0000-0000-000000000101', 5, 'Dr. Priya explained every marker clearly and the live queue status kept our arrival exact.', true, 'published', 'Thank you Ananya! Wishing you continued good health.', now() - interval '1 day'),
  ('76000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '64000000-0000-0000-0000-000000000201', '75000000-0000-0000-0000-000000000201', 5, 'Smooth digital check-in at Banjara Hills and thorough cardiology review.', true, 'published', 'Appreciate your feedback Rohan!', now() - interval '12 hours'),
  ('76000000-0000-0000-0000-000000000202', 'b1000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '64000000-0000-0000-0000-000000000202', '75000000-0000-0000-0000-000000000202', 5, 'Clear recovery plan for runner knee without rushing the consultation.', true, 'published', NULL, NULL),
  ('76000000-0000-0000-0000-000000000301', 'b1000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004', '64000000-0000-0000-0000-000000000301', '75000000-0000-0000-0000-000000000301', 5, 'Clean, painless scaling and great live token display in Danavaipeta.', true, 'published', 'Thank you Sneha! See you at your 6-month check.', now() - interval '1 day'),
  ('76000000-0000-0000-0000-000000000401', 'b4000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'df94f477-67a3-5ba9-8450-e31dc503936a', '75000000-0000-0000-0000-000000000401', 5, 'Meera nailed the layers on the first try and zero wait time.', true, 'published', 'Loved styling your hair Ananya!', now() - interval '6 hours'),
  ('76000000-0000-0000-0000-000000000701', 'b4000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000004', '64000000-0000-0000-0000-000000000701', '75000000-0000-0000-0000-000000000701', 5, 'Calm salon interior and fantastic blowout in Jubilee Hills.', true, 'published', NULL, NULL),
  ('76000000-0000-0000-0000-000000000801', 'b4000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000005', '64000000-0000-0000-0000-000000000801', '75000000-0000-0000-0000-000000000801', 5, 'Best fade and hot towel shave in Mumbai.', true, 'published', 'Glad you enjoyed it Aditya!', now() - interval '8 hours'),
  ('76000000-0000-0000-0000-000000000901', 'b2000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '4582900e-38a1-5260-8c46-2225a8273404', '75000000-0000-0000-0000-000000000901', 5, 'Vikram fixed my squat depth in one 60-minute session.', true, 'published', NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- 14. Payment Orders, Transactions, Invoices & Refunds (for Admin Finance Reconciliation & Business Reports)
INSERT INTO payment_orders (id, business_id, customer_user_id, purpose, reference_type, reference_id, amount_minor, discount_minor, tax_minor, currency, provider, provider_order_id, status, paid_at) VALUES
  ('77000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'appointment', 'appointment', '75000000-0000-0000-0000-000000000101', 80000, 0, 0, 'INR', 'razorpay', 'order_seed_apollo_101', 'paid', now() - interval '2 days'),
  ('77000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'appointment', 'appointment', '75000000-0000-0000-0000-000000000201', 90000, 0, 0, 'INR', 'razorpay', 'order_seed_sahyadri_201', 'paid', now() - interval '1 day'),
  ('77000000-0000-0000-0000-000000000401', 'b4000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'appointment', 'appointment', '75000000-0000-0000-0000-000000000401', 48000, 12000, 0, 'INR', 'razorpay', 'order_seed_luxeglow_401', 'paid', now() - interval '1 day'),
  ('77000000-0000-0000-0000-000000000901', 'b2000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'appointment', 'appointment', '75000000-0000-0000-0000-000000000901', 120000, 0, 0, 'INR', 'razorpay', 'order_seed_ironpulse_901', 'paid', now() - interval '2 days'),
  ('77000000-0000-0000-0000-000000000902', 'b2000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'appointment', 'appointment', '75000000-0000-0000-0000-000000000902', 140000, 0, 0, 'INR', 'razorpay', 'order_seed_titan_902', 'paid', now() - interval '3 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO payment_transactions (id, business_id, payment_order_id, provider_payment_id, status, amount_minor, method, fee_minor, occurred_at) VALUES
  ('78000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000101', 'pay_seed_apollo_101',    'captured', 80000,  'upi',  1600, now() - interval '2 days'),
  ('78000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '77000000-0000-0000-0000-000000000201', 'pay_seed_sahyadri_201',  'captured', 90000,  'card', 1800, now() - interval '1 day'),
  ('78000000-0000-0000-0000-000000000401', 'b4000000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000401', 'pay_seed_luxeglow_401',  'captured', 48000,  'upi',  960,  now() - interval '1 day'),
  ('78000000-0000-0000-0000-000000000901', 'b2000000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000901', 'pay_seed_ironpulse_901', 'captured', 120000, 'upi',  2400, now() - interval '2 days'),
  ('78000000-0000-0000-0000-000000000902', 'b2000000-0000-0000-0000-000000000002', '77000000-0000-0000-0000-000000000902', 'pay_seed_titan_902',     'captured', 140000, 'card', 2800, now() - interval '3 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO invoices (id, business_id, payment_order_id, invoice_number, subtotal_minor, tax_minor, total_minor, currency) VALUES
  ('79000000-0000-0000-0000-000000000101', 'b1000000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000101', 'INV-2026-00001', 80000,  0, 80000,  'INR'),
  ('79000000-0000-0000-0000-000000000201', 'b1000000-0000-0000-0000-000000000002', '77000000-0000-0000-0000-000000000201', 'INV-2026-00001', 90000,  0, 90000,  'INR'),
  ('79000000-0000-0000-0000-000000000401', 'b4000000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000401', 'INV-2026-00001', 60000,  0, 48000,  'INR'),
  ('79000000-0000-0000-0000-000000000901', 'b2000000-0000-0000-0000-000000000001', '77000000-0000-0000-0000-000000000901', 'INV-2026-00001', 120000, 0, 120000, 'INR'),
  ('79000000-0000-0000-0000-000000000902', 'b2000000-0000-0000-0000-000000000002', '77000000-0000-0000-0000-000000000902', 'INV-2026-00001', 140000, 0, 140000, 'INR')
ON CONFLICT (id) DO NOTHING;

-- 15. Favourites & Notifications for Demo Customer AND Existing Signed-Up Customer Accounts
INSERT INTO customer_favourites (user_id, business_id)
SELECT u.id, b.id
FROM users u
CROSS JOIN businesses b
WHERE b.id IN (
  'b1000000-0000-0000-0000-000000000001',
  'b4000000-0000-0000-0000-000000000001',
  'b2000000-0000-0000-0000-000000000001',
  'b1000000-0000-0000-0000-000000000003'
)
AND (
  u.id IN ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002')
  OR (
    u.status = 'active'
    AND NOT EXISTS (SELECT 1 FROM platform_admins pa WHERE pa.user_id = u.id)
    AND u.email NOT LIKE 'owner@%'
  )
)
ON CONFLICT DO NOTHING;

-- Also seed sample notifications & upcoming appointments for any existing signed-up customer accounts
DO $$
DECLARE
  cust RECORD;
  cust_profile_id uuid;
  appt_id uuid;
  slot_offset int := 0;
BEGIN
  FOR cust IN
    SELECT id, full_name, email, phone
    FROM users
    WHERE email IN ('kondurihemanth0912@gmail.com', 'konduriyanadi@gmail.com', 'customer@turno.local')
    ORDER BY email
  LOOP
    INSERT INTO business_customers (id, business_id, user_id, full_name, phone, email, marketing_consent)
    VALUES (
      gen_random_uuid(),
      'b1000000-0000-0000-0000-000000000002',
      cust.id,
      COALESCE(NULLIF(cust.full_name, ''), split_part(cust.email, '@', 1)),
      cust.phone,
      cust.email,
      true
    )
    ON CONFLICT (business_id, user_id) WHERE user_id IS NOT NULL DO NOTHING;

    SELECT id INTO cust_profile_id
    FROM business_customers
    WHERE business_id = 'b1000000-0000-0000-0000-000000000002' AND user_id = cust.id
    LIMIT 1;

    INSERT INTO notifications (id, business_id, user_id, channel, event_type, payload, related_type, related_id, status, dedupe_key, sent_at)
    VALUES (
      gen_random_uuid(),
      'b1000000-0000-0000-0000-000000000001',
      cust.id,
      'in_app',
      'queue.nearing_turn',
      '{"tokenLabel":"C002"}'::jsonb,
      'queue_entry',
      'd65c57b3-45a5-5cd5-a98c-fff25c5f905f',
      'sent',
      'seed:welcome:' || cust.id::text,
      now() - interval '25 minutes'
    )
    ON CONFLICT DO NOTHING;

    IF cust.email <> 'customer@turno.local' AND cust_profile_id IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM appointments WHERE customer_user_id = cust.id) THEN
        slot_offset := slot_offset + 1;
        appt_id := gen_random_uuid();
        INSERT INTO appointments (
          id, business_id, branch_id, provider_id, service_id, business_customer_id, customer_user_id, booked_by_user_id,
          source, status, starts_at, ends_at, reason, price_minor, payment_status
        ) VALUES (
          appt_id,
          'b1000000-0000-0000-0000-000000000002',
          '61000000-0000-0000-0000-000000000201',
          '64000000-0000-0000-0000-000000000202',
          '66000000-0000-0000-0000-000000000202',
          cust_profile_id,
          cust.id,
          cust.id,
          'online',
          'scheduled',
          ((((now() AT TIME ZONE 'Asia/Kolkata')::date + 3) + time '15:00') AT TIME ZONE 'Asia/Kolkata') + (slot_offset * interval '1 hour'),
          ((((now() AT TIME ZONE 'Asia/Kolkata')::date + 3) + time '15:25') AT TIME ZONE 'Asia/Kolkata') + (slot_offset * interval '1 hour'),
          'Follow-up orthopedic consultation',
          75000,
          'pay_at_location'
        );
      END IF;
    END IF;
  END LOOP;
END $$;

-- 16. Platform Announcements, Support Tickets & Audit Trail
INSERT INTO platform_settings (key, value) VALUES
  (
    'announcements',
    '[
      {"id":"ann_seed_1","title":"15 Showcase Businesses Across 10 Cities","body":"Explore clinics, salons, and fitness clubs with instant slots and live walk-in queues.","audience":"all","publishedAt":"2026-12-28T09:00:00Z"},
      {"id":"ann_seed_2","title":"Live Waiting-Room Displays Enabled","body":"Clinics and salons can broadcast real-time token boards at /waiting-room/<slug>/<branch>.","audience":"businesses","publishedAt":"2026-12-27T11:30:00Z"}
    ]'::jsonb
  )
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

INSERT INTO support_tickets (id, business_id, raised_by, category, subject, status, priority) VALUES
  ('85bc5705-989e-59c8-8bb4-5d62217bf102', 'b4000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000004', 'billing',   'Settlement payout schedule for Razorpay UPI orders', 'pending',  'high'),
  ('85bc5705-989e-59c8-8bb4-5d62217bf103', 'b2000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000004', 'account',   'Enable multi-branch QR pass check-in for Gachibowli', 'resolved', 'normal')
ON CONFLICT (id) DO NOTHING;

INSERT INTO support_ticket_messages (id, ticket_id, author_id, body) VALUES
  ('494a2472-5326-5844-a24c-4dee514b9102', '85bc5705-989e-59c8-8bb4-5d62217bf102', '50000000-0000-0000-0000-000000000004', 'Can you confirm T+2 settlement timing for prepaid balayage bookings?'),
  ('494a2472-5326-5844-a24c-4dee514b9103', '85bc5705-989e-59c8-8bb4-5d62217bf103', '00000000-0000-0000-0000-000000000001', 'All-branch QR check-in is now active on your Titan Strength Enterprise subscription.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO audit_logs (id, business_id, actor_user_id, actor_kind, action, entity_type, entity_id, reason) VALUES
  ('88000000-0000-0000-0000-000000000001', NULL, '00000000-0000-0000-0000-000000000001', 'super_admin', 'business.approved', 'business', 'b1000000-0000-0000-0000-000000000002', 'Verified clinical establishment license and branch details.'),
  ('88000000-0000-0000-0000-000000000002', NULL, '00000000-0000-0000-0000-000000000001', 'super_admin', 'business.approved', 'business', 'b4000000-0000-0000-0000-000000000002', 'Verified studio registration and GST documents.'),
  ('88000000-0000-0000-0000-000000000003', NULL, '00000000-0000-0000-0000-000000000001', 'super_admin', 'business.rejected', 'business', 'b3000000-0000-0000-0000-000000000005', 'Expired registration PDF submitted; asked owner to re-upload.')
ON CONFLICT DO NOTHING;

COMMIT;
