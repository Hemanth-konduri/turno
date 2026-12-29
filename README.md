# Turno

[Try Turno](https://turno-three-ecru.vercel.app/) · [API reference](API.md)

Turno helps a customer answer two questions before leaving home. **Can I book a slot? How long is the queue right now?** Clinics, salons and gyms use the same platform to coordinate appointments, walk-ins and memberships.

![Customer booking and service discovery in Turno](docs/screenshots/turno-01-home.webp)

## Follow a visit

1. **Find a service.** Customers search by location, date and service, then choose a business.
2. **Track a turn.** A queue pass shows the current token, the number of people ahead and an estimated wait.
3. **Run the front desk.** Staff manage appointments, queue movements and team schedules in their business workspace.

| Customer queue pass | Staff workspace |
| --- | --- |
| ![Queue position and estimated waiting time](docs/screenshots/turno-02-live.webp) | ![Daily appointments and queue tools](docs/screenshots/turno-04-tools.webp) |

## Under the hood

| Directory | Responsibility |
| --- | --- |
| [apps/web](apps/web) | Next.js customer pages and business dashboard |
| [apps/api](apps/api) | NestJS endpoints, Socket.IO queue updates and background jobs |
| [packages/shared](packages/shared) | Shared TypeScript contracts, permissions and formatting |

PostgreSQL separates records by business. The API coordinates scheduling and live updates, while background jobs handle tasks such as waitlist offers. Razorpay handles payment flows.

## Local development

Use Node.js 22.13 or newer and npm. You need a **provisioned Turno database**. Blank PostgreSQL instances lack the required tables and policies. Database setup, seed data and production configuration are maintained privately.

1. Run `npm ci` in the repository root.
2. Copy [.env.example](.env.example) to `.env`. Supply your own database connection, application origins, authentication secrets and any integration keys you use. Use separate secrets for the API and portal gateway.
3. Build shared code with `npm run build --workspace=@turno/shared`.
4. Run `npm run dev:api` and `npm run dev:web` in separate terminals. Open [localhost:3000](http://localhost:3000).

Use `npm run typecheck` for the workspace checks and `npm run build` for a production build.
