# Turno Backend API Reference (Phase 1 & Phase 2)

Base URL: `http://localhost:4000`  
Auth Header: `Authorization: Bearer <accessToken>`

## Health
- `GET /health` — Service and PostgreSQL connectivity status.

## Authentication and identity

Browser forms use the same-origin Next.js gateway at `/api/portal/{customer|business|admin}`. The gateway forwards an allowlisted path, enforces the request origin, and stores an opaque, host-only HttpOnly session cookie for each audience. Protected Nest endpoints accept the server session as a bearer token. Admin endpoints also require the trusted gateway on the private staff origin.

- `POST /auth/otp/send` sends an email or phone code.
- `POST /auth/otp/verify` accepts one contact, code, optional full name and optional new password. Password changes revoke existing customer sessions.
- `POST /auth/login` accepts a verified identifier and password.
- `GET /auth/me`, `PATCH /auth/me` and `POST /auth/logout` read the session, update the profile and revoke a session.
- `POST /passkeys/begin` and `POST /passkeys/finish` register and authenticate business or admin credentials. Challenges expire after five minutes.
- `GET /business-applications/mine` lists the owner's applications. `POST /business-applications/revise` submits corrections with a replacement PDF.
- `POST /auth/invitations/accept` accepts a staff invitation bound to a verified contact.
- Admin application decisions accept an official subdomain and return the customer website and staff URL. An activation link is available for manual delivery when email delivery is unavailable.

## Customer Account (`/me`)
- `GET /me/account` — Appointments, queue history, memberships, class bookings, payments, dependents, notifications
- `POST /me/dependents` — `{ fullName, relationship?, dateOfBirth?, gender? }`
- `GET /me/notification-preferences`
- `PUT /me/notification-preferences` — `{ channel, eventType, enabled }`
- `PATCH /me/notifications/:notificationId/read` — Mark in-app notification as read
- `POST /me/push-devices` & `DELETE /me/push-devices/:token` — Register/unregister FCM push tokens

## File Storage (`/storage` — Supabase Storage `turno-files`)
- `POST /storage/signed-upload` — `{ scope: "business_brand" | "provider_photo" | "verification_doc" | "user_avatar", businessId?, fileName }`
- `POST /storage/signed-download` — `{ storagePath, expiresInSeconds? }`

## Public Marketplace & Profiles (`/marketplace`)
- `GET /marketplace/businesses?q=&category=&city=&specialization=&maxFeeMinor=`
- `GET /marketplace/businesses/:slug` — Public profile, branches, departments, doctors, services, intake fields, reviews, gym plans
- `GET /marketplace/providers/:providerId/slots?branchId=&serviceId=&date=YYYY-MM-DD` — Live available slots

## Business Onboarding & Workspace (`/businesses`)
- `POST /businesses/apply` — Apply to register a business (`pending_review`)
- `GET /businesses/:businessId/dashboard` — Tenant summary, branches, providers, services, today metrics
- `PATCH /businesses/:businessId/profile` — Update branding/profile (`business.manage`)
- `PATCH /businesses/:businessId/settings` — Update booking/waitlist policies (`settings.manage`)
- `POST /businesses/:businessId/branches` (`branch.manage`)
- `POST /businesses/:businessId/departments` (`branch.manage`)
- `POST /businesses/:businessId/providers` (`staff.manage`)
- `POST /businesses/:businessId/services` (`service.manage`)
- `GET /businesses/:businessId/staff` & `POST /businesses/:businessId/staff/invite` (`staff.manage`)
- `GET /businesses/:businessId/forms` & `PUT /businesses/:businessId/forms` (`settings.manage`)
- `GET /businesses/:businessId/reports/summary?days=30` (`report.read`)
- `GET /businesses/:businessId/audit-logs?limit=50` (`audit.read`)
- `GET /businesses/:businessId/verification-documents` & `POST /businesses/:businessId/verification-documents` (`business.manage`)

## Hospital and clinic workspace

Open **Business workspace → Clinic** for businesses in the `hospital` category. The Next.js server calls `POST /businesses/:businessId/clinic` with a business session. Each request includes a branch UUID in `branch` and one of the actions below. Send scalar values as strings. Dates use `YYYY-MM-DD` in the branch time zone.

| Action | Additional fields | Result |
| --- | --- | --- |
| `access` | None | Current staff permissions and assigned doctor IDs |
| `visits` | `date` | Branch visits, including active queue references. Doctors with personal access see their own visits. |
| `patients` | Optional `search`, zero-based `page` | Up to 20 matching contacts with a total count |
| `patient` | `patient` | Appointment and walk-in history at this branch |
| `savePatient` | `name`, `phone`, optional `email`, `dob` and existing `patient` ID | Creates or edits a business contact. Staff with branch-only access register new contacts during booking. |
| `schedule` | `doctor` | Weekly rules and upcoming blocks |
| `rule` | `doctor`, ISO `weekday`, `start` and `end` in HH:mm, `minutes`, `reserve`, optional rule ID in `item` | Adds or edits a weekly shift |
| `block` | `doctor`, `kind` of leave, break or blocked, local `start` and `end` in YYYY-MM-DDTHH:mm, optional `reason` | Blocks time without moving existing bookings |
| `removeRule`, `removeBlock` | `doctor`, `item` | Removes a shift or block. Removing the last shift restores branch hours. |
| `notes`, `addNote` | `visit`, plus `note` and optional `followUp` on write | Reads intake and note history or appends an attributed appointment event. Requires sensitive access and ownership or an assigned doctor profile. |
| `report` | Inclusive `from` and `to` dates spanning up to 366 days | Per-doctor appointment counts and paid booking values by currency, plus queue totals and average wait |

Reception uses the existing slot and staff booking endpoints. Queue-linked visits advance in Live queue. Follow-up dates are recorded with the note and do not schedule another visit. Reports use appointment dates and session dates. Paid booking value is not a payout reconciliation.

## Scheduling & Appointments
- `GET /marketplace/providers/:providerId/slots?branchId=&serviceId=&serviceIds=&resourceId=&date=YYYY-MM-DD` — Live slots supporting multi-service combined durations & resource conflicts
- `GET /businesses/:businessId/providers/:providerId/schedule`
- `POST /businesses/:businessId/providers/:providerId/availability-rules`
- `POST /businesses/:businessId/providers/:providerId/availability-exceptions`
- `POST /appointments` — Customer online booking (`serviceId` or `serviceIds[]`, optional `resourceId`, `online` hold or `pay_at_location`)
- `POST /appointments/:appointmentId/cancel` — Customer cancel (triggers waitlist)
- `POST /appointments/:appointmentId/reschedule` — Customer reschedule (releases old slot to waitlist)
- `POST /appointments/:appointmentId/review` — Verified post-completion review
- `GET /businesses/:businessId/appointments` — Staff/doctor/stylist appointment list (`appointment.read` or `appointment.read_own`)
- `POST /businesses/:businessId/appointments` — Reception/phone appointment creation (`appointment.manage`)
- `POST /businesses/:businessId/appointments/:appointmentId/transition` — State transitions (triggers waitlist on cancel)

## Salon Operations, Resources, Skills, Coupons & Reviews (Phase 3)

### Owner dashboard

Open **Business workspace → Salon** for businesses in the `salon` category. The server calls `POST /businesses/:businessId/salon/desk` with a business session, a branch UUID in `branch`, an `action` and string fields. Branch-local dates use YYYY-MM-DD. Prices returned by the API use minor units.

| Action | Fields and behavior |
| --- | --- |
| `overview` | Send `date` for bookings, staff permissions, resources and branch packages. Stylists with personal access see their own visits. |
| `schedule`, `rule`, `block`, `removeRule`, `removeBlock` | Use the same shift fields as the clinic workspace. The shared editor sends the stylist or beautician profile ID in `doctor`. |
| `resource` | Send `name`, `type` and `active`, plus an existing resource ID in `item` for edits. Active future bookings prevent deactivation. |
| `assign` | Send `visit`, `previous` and `resource`. Empty resource IDs indicate no assignment. The current assignment must match the previous one. |
| `package` | Send `name`, comma-separated ordered service IDs in `services`, decimal `price`, `active` and optional `item` for edits. Each bundle covers one visit with one provider. |
| `slots`, `book` | Send `date`, `provider`, optional `resource` and either `package` or comma-separated `services`. To book, include the selected ISO `start`, quoted minor-unit `total`, client `name` and `phone`. |
| `bill` | Send `visit`, minor-unit `total` and `method` of cash, card or upi. Records a verified in-person payment for a completed visit and issues an invoice. It does not initiate a transfer or charge a card. |
| `receipt` | Send `visit` to retrieve an existing paid receipt. Billing and receipts require both appointment management and finance access. |
| `report` | Send inclusive `from` and `to` dates, up to 366 days. Results group bookings, completed visits, cancellations, no-shows, paid amounts and outstanding balances by stylist and currency. |

Package definitions live in branch-specific business settings. Booking stores the service names, durations and allocated prices in `appointment_services`. Updating a package leaves existing visits unchanged.
- `GET /businesses/:businessId/service-categories` & `POST /businesses/:businessId/service-categories` (`service.manage`)
- `GET /businesses/:businessId/resources` & `POST /businesses/:businessId/resources` (`branch.manage` — rooms, chairs, equipment)
- `GET /businesses/:businessId/providers/:providerId/services` & `PUT /businesses/:businessId/providers/:providerId/services` (`staff.manage` — stylist skill assignments & overrides)
- `GET /businesses/:businessId/customers?q=` & `GET /businesses/:businessId/customers/:customerId/history` (`customer.read`)
- `GET /businesses/:businessId/reports/salon?days=30` (`report.read` — sales by service, stylist utilization, repeat customer rate)
- `POST /businesses/:businessId/reviews/:reviewId/respond` (`review.respond`)
- `POST /marketplace/businesses/:slug/coupons/validate` — Public coupon validation & discount preview
- `GET /businesses/:businessId/coupons` & `POST /businesses/:businessId/coupons` (`coupon.manage`)

## Queues, QR Tracking, Waiting Room & Waitlist
- `GET /public/queue/:token` — Guest live queue tracker (no PII)
- `POST /public/queue/:token/leave` — Explicit queue exit
- `POST /public/queue/:token/offers/:offerId/respond` — `{ accept: boolean }` for cancellation-to-waitlist slot offers
- `POST /public/queue/recover/request-otp` & `POST /public/queue/recover/verify`
- `GET /public/businesses/:slug/waiting-room/:branchSlug` — Waiting-room display board (no PII)
- `GET /businesses/:businessId/queues/sessions` & `POST /businesses/:businessId/queues/sessions`
- `PATCH /businesses/:businessId/queues/sessions/:sessionId` — Open/pause/close, `delayMinutes`, `avgServiceMinutes`
- `GET /businesses/:businessId/queues/sessions/:sessionId/entries`
- `POST /businesses/:businessId/queues/sessions/:sessionId/walk-ins` — Atomic token + QR token generation
- `POST /businesses/:businessId/queues/sessions/:sessionId/checkin-appointment`
- `POST /businesses/:businessId/queues/sessions/:sessionId/call-next`
- `POST /businesses/:businessId/queues/entries/:entryId/transition`
- `POST /businesses/:businessId/queues/entries/:entryId/priority` — Audited priority override (`queue.override` + reason)

### WebSocket (`/queues` Socket.IO namespace)
- Client emits `joinSession` with `{ queueSessionId }`
- Server broadcasts `queue.updated` (`QueueSocketUpdatePayload`) on queue/session/offer mutations

## Payments & Refunds
- `POST /payments/orders/appointment` — Server-side Razorpay order creation (supports optional `couponCode`)
- `POST /payments/orders/membership` — Server-side Razorpay order creation for gym memberships (supports optional `couponCode`)
- `POST /payments/orders/:orderId/simulate-capture` — Dev-only webhook simulation when Razorpay keys are unset
- `POST /webhooks/razorpay` — HMAC-SHA256 verified, idempotent webhook reconciliation (confirms held bookings & activates paid memberships)
- `GET /businesses/:businessId/payments` (`finance.read`)
- `POST /businesses/:businessId/refunds` (`finance.refund`)

## Gym & Fitness Centre (Phase 4)

### Business owner dashboard (Phase 6)

Use a business session to POST JSON to `/businesses/:businessId/gym/desk`. Each request includes `branch` (UUID), `action` and string fields. Call `overview` for branch-local today, permitted tools, facilities and plans. The API checks branch access on every request.

- Memberships support `members`, `contact`, `enroll`, `renew`, `assign`, `freeze`, `resume` and `cancel`. For in-person sales, confirm receipt before submitting the plan ID, total in minor units and method (cash, card or UPI). A renewal starts after the current term or today if expired.
- Use `pass` for a short-lived credential and `scan` for entry. Check the returned granted flag. Use `attendance` without a date for current visits and `checkout` to close one.
- Use `facility`, `classes`, `class`, `reserve`, `mark`, `finishClass` and `cancelClass` for class operations. Schedule in branch time.
- Use `report` with inclusive ISO dates from and to (up to 366 days). Sales use activation dates. Visits and classes use check-in and scheduled start dates respectively.
- Enable the existing lifecycle worker with `ENABLE_JOBS` for automatic freeze and expiry transitions.

- `GET /marketplace/businesses/:slug/classes?branchId=` — Public upcoming group classes & capacity counts
- `POST /memberships/purchase` — Initiate membership purchase (`pending_payment`)
- `GET /memberships/:membershipId/qr-pass` — Issue short-lived signed QR pass (`120s` TTL)
- `POST /memberships/:membershipId/freeze` — Request membership pause/freeze within plan rules
- `POST /classes/:classSessionId/book` & `POST /classes/:classSessionId/cancel` — Atomic class booking + auto-waitlist promotion
- `GET /businesses/:businessId/facilities` & `POST /businesses/:businessId/facilities` (`service.manage`)
- `GET /businesses/:businessId/membership-plans` & `POST /businesses/:businessId/membership-plans` (`service.manage`)
- `POST /businesses/:businessId/memberships/checkin/scan` (`membership.checkin` — verifies signature, replay, status, branch & facility permissions)
- `POST /businesses/:businessId/attendance/:attendanceId/checkout` (`membership.checkin`)
- `POST /businesses/:businessId/memberships/:membershipId/rotate-qr` (`membership.manage`)
- `POST /businesses/:businessId/memberships/:membershipId/trainer` (`membership.manage`)
- `POST /businesses/:businessId/classes` & `POST /businesses/:businessId/classes/:classSessionId/bookings/:bookingId/attendance` (`class.manage`)
- `GET /businesses/:businessId/reports/gym?days=30` (`report.read` — daily attendance, peak hours, membership counts, denied scans)

## Domains, Plan Limits & Support Tickets (Phase 5)
- `GET /marketplace/resolve-host?host=` — Host-based tenant resolution (verified custom domains & `<slug>.turno.local` subdomains)
- `GET /marketplace/announcements` — Public platform announcements
- `GET /businesses/:businessId/domains` & `POST /businesses/:businessId/domains` (`business.manage` + `custom_domain` plan feature check)
- `POST /businesses/:businessId/domains/:domainId/verify` & `POST /businesses/:businessId/domains/:domainId/primary` (`business.manage`)
- `POST /support/tickets` & `GET /support/tickets?businessId=`
- `GET /support/tickets/:ticketId` & `POST /support/tickets/:ticketId/messages`

## Super Admin (`/admin`)
- `GET /admin/overview`
- `GET /admin/applications?status=`
- `POST /admin/applications/:businessId/decision` — `{ decision: "approved" | "rejected" | "suspended", reason? }`
- `GET /admin/plans` & `PATCH /admin/plans/:code`
- `PUT /admin/businesses/:businessId/subscription` — Assign/upgrade SaaS plan & limit overrides
- `GET /admin/finance/reconciliation?days=30` — Gross volume, refunds, commission bps & net business payout summary
- `PATCH /admin/reviews/:reviewId/moderation` — `{ status: "published" | "hidden", reason? }`
- `POST /admin/announcements`
- `GET /admin/settings` & `PUT /admin/settings/:key`
- `GET /admin/support/tickets` & `PATCH /admin/support/tickets/:ticketId`
- `GET /admin/audit-logs?limit=50`
