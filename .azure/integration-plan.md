# Umoja integration hand-off

## Backend
- Project: repository root (`src/server.ts`)
- Run: `npm run dev` (API on `http://localhost:8787`)
- Build: `npm run build`
- Health: `GET /api/health`
- Persistence caveat: current `src/data/store.ts` is an empty in-memory development adapter; it is not production persistence and resets on restart.

## Frontend
- Project: `services/web`
- Dev: from repository root, `npm run dev:web` (Vite; API proxy to port 8787)
- Build: `npm --prefix services/web run build`
- API seam: `services/web/src/main.tsx` `api<T>()` helper; live API requests are already wired to `/api/*`.
- Mock files/data: none. Do not add seed data.

## API route inventory
- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/campaigns`, `POST /api/campaigns`, `GET /api/campaigns/:id`, `PATCH /api/campaigns/:id`, `POST /api/campaigns/:id/publish`, `GET /api/campaigns/:id/pledges`
- `GET /api/dashboard/campaigns`
- `POST /api/campaigns/:id/updates`, `POST /api/campaigns/:id/photos`, `POST /api/campaigns/:id/comments`
- `POST /api/campaigns/:id/pledges`, `POST /api/campaigns/:id/contributions/checkout`, `POST /api/campaigns/:id/reports`
- `POST /api/payments/paystack/webhook`
- `GET /api/admin/reports`, `POST /api/admin/reports/:id/review`, `GET /api/admin/users`, `POST /api/admin/users/:id/suspend`, `GET /api/admin/payments`, `GET /api/admin/audit`

## Database
- Type: PostgreSQL
- Schema: `db/migrations/001_initial.sql` (schema only; no seed data)
- Migration runner: `npm run db:migrate` applies ordered SQL files in `db/migrations/`.
- Connection: set `DATABASE_URL` in the ignored local `.env` file (copy `.env.example`); dotenv loads it for API and migration commands.
- `db/migrations/002_application_state.sql` adds the current adapter's durable PostgreSQL JSONB snapshot. API health reports `persistence: "postgres"` when configured and `"memory"` otherwise.
- The adapter currently keeps a single process-local cache and persists each response before returning it. Use one API instance; move to row-level repository operations/locking before running multiple API instances or scaling production traffic.
- No local PostgreSQL service or `DATABASE_URL` was available during integration, so applying migrations and verifying restart persistence against a live database remains pending.
- Computer photo uploads are local-preview only: JPEG, PNG, or WebP up to 5 MB are stored under the gitignored `uploads/` directory. The production upload route stays disabled until durable object storage is approved and configured; image URLs remain supported.

## Shared types
- Backend types: `src/domain/types.ts`
- Frontend API-facing types: currently defined locally in `services/web/src/main.tsx`; extract to a shared package only if needed.

## Services
- Essential: React/Vite web, Express API, PostgreSQL persistence.
- Enhancements / gated: Paystack hosted checkout and direct organizer payout (currently blocked), email/SMS verification, Google OAuth.
- Live payments must remain disabled until Kenya/KES eligibility, methods, organizer onboarding, and a compliant direct payout path are confirmed.
