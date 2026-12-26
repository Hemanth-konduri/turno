# Turno — Multi-Service Appointment, Queue & Membership Platform (Backend & Database)

Phases 1–5 backend implementation (Platform Foundation + Hospital & Clinic + Salon & Beauty Parlour + Gym & Fitness Centre + Platform Expansion) built on the architecture report and `schema.sql`. The Next.js frontend includes customer accounts, business onboarding, workspace sign-in and a private super-admin review dashboard.

## Workspace Structure

- `schema.sql` — PostgreSQL 16 schema (identity, multi-tenant RBAC + RLS, scheduling exclusion constraints, queues + waitlist offers, salon/gym tables, payments, audit logs, outbox).
- `db/` — `02-app-auth.sql` (auth credentials & OTP challenges) + `seed.sql` / `seed.mjs` (demo clinic **Apollo Care Clinic**, demo salon **Luxe Glow Salon & Studio**, pending clinic application, and demo gym **IronPulse Fitness**).
- `packages/shared` — `@turno/shared` TypeScript contracts, permissions, and formatting helpers.
- `apps/api` — NestJS modular monolith API + Socket.IO live queue gateway + `pg-boss` PostgreSQL background jobs + Razorpay orders & signed webhooks.
- `API.md` — Full REST & WebSocket endpoint reference.

## Authentication setup

Use Node 22.13 or later. Start the API and web app in separate terminals with `npm run dev:api` and `npm run dev:web`. Both read the workspace `.env`. Set `WEB_URL` to the public origin and `PORTAL_GATEWAY_SECRET` to a random 32-byte secret shared only by the web server and API. Configure Supabase email or SMS OTP delivery, including the numeric token in the email template. Customer signup and password recovery both verify contact ownership.

For an existing Turno database, run `npm run db:migrate:auth` as the trusted database owner before starting the updated app. The migration creates session, passkey and invitation storage and changes pending owners to invited. Existing browser and bearer-token sessions require a new sign-in. Fresh Docker development databases apply the migration during initialization. Use the seed command only for development. Set `NODE_EXTRA_CA_CERTS` when a managed database requires a private certificate authority.

### Business access

Open `/business/apply`, verify the owner email, complete the application and attach a registration PDF. Applicants can track status and submit corrections at `/business/status`. The review screen assigns a unique subdomain and issues a 24-hour invitation bound to the owner. Configure `RESEND_API_KEY` and `INVITATION_FROM` for automatic delivery from a verified sender. Otherwise the private dashboard displays the invitation for delivery to the verified owner. Reissuing an invitation invalidates the previous link.

Configure wildcard DNS and HTTPS for `PLATFORM_BASE_DOMAIN` before setting `PLATFORM_WILDCARD_TLS_READY=true`. The public website resolves the assigned host to its approved business. Staff use the central workspace URL and a user-verified passkey. A custom hostname needs DNS TXT verification and a deployed certificate. The infrastructure operator sets its `business_domains.ssl_status` to `active` after confirming HTTPS routing to Turno.

### Private administrator access

1. Give the designated staff identity an active Turno user row and a `platform_admins` row with role `super_admin` through trusted database administration.
2. Set `ADMIN_ORIGIN` to a separate HTTPS hostname with private DNS. Restrict its ingress to the staff VPN. Bind the web and API origins to loopback or firewall them to the proxy. The private proxy overwrites `X-Turno-Private-Edge` with `ADMIN_EDGE_SECRET`; the public proxy strips that header. Use distinct random secrets of at least 32 bytes for the edge and gateway. See [the Caddy example](deploy/Caddyfile.auth.example).
3. Set `ADMIN_BOOTSTRAP_EMAIL` to the designated email and `ADMIN_BOOTSTRAP_SECRET` to an independent, out-of-band setup secret. From the VPN, visit the staff hostname at `/admin`, select first-time setup, and register a passkey. Remove the bootstrap secret after enrollment and restart the API. Register a backup key in the dashboard. A lost-key reset requires trusted operator intervention.
4. Sign in at the staff hostname to reach `/admin/dashboard`. The public host returns 404 for admin routes. Admin sessions expire after 30 minutes and decisions require a passkey verification within the last five minutes. Logout revokes the session immediately.

## Quick Start

1. **Install dependencies & configure env**
   ```bash
   npm install
   cp .env.example .env
   ```

2. **Start PostgreSQL 16 (auto-loads `schema.sql`, `db/02-app-auth.sql`, and `db/seed.sql`)**
   ```bash
   docker compose up -d postgres
   ```
   *(If connecting to an already-running PostgreSQL database, run `node db/seed.mjs --with-schema`.)*

3. **Build & run the NestJS API**
   ```bash
   npm run build
   npm run dev:api
   ```
   API runs on `http://localhost:4000` (health check: `GET /health`).

4. **Demo Accounts (Password: `Password123!`)**
   - Super Admin: `admin@turno.local`
   - Clinic Owner: `owner@apollocare.local`
   - Clinic Manager: `manager@apollocare.local`
   - Receptionist: `reception@apollocare.local`
   - Doctor: `priya@apollocare.local`
   - Salon Owner / Stylist: `owner@luxeglow.local` / `meera@luxeglow.local` (Coupon: `WELCOME20`)
   - Gym Owner / Trainer: `owner@ironpulse.local` / `vikram@ironpulse.local`
   - Customer: `customer@turno.local`
   - Seeded Public Queue Token: `demo-token-c002` (`GET /public/queue/demo-token-c002`)

5. **Run Typecheck, Build & Tests**
   ```bash
   npm run typecheck
   npm run build
   npm test
   ```
