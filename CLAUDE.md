# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev          # Start local dev server
npm run build        # Production build (TypeScript checked)
npm run db:generate  # Generate Drizzle migration files from schema changes
npm run db:push      # Push schema directly to Neon (dev/staging only — no migration file)
npm run db:studio    # Open Drizzle Studio to browse the database
npm run db:migrate -- --dry-run  # List pending migrations without changing anything (needs DATABASE_URL in the environment)
npx tsx scripts/seed-admin.ts    # Seed/promote jason.carney@gmail.com to admin role
node scripts/test-connection.mjs # Test Neon DB connectivity
```

Push dev only. Never push main. A GitHub workflow (`.github/workflows/ci.yml`) applies pending migrations to the Neon dev branch, runs checks, then checks production with a read-only `--dry-run`. If production has pending migrations, it backs production up to a Neon branch (`backup-<short-sha>`, kept 7 days) and applies them. If nothing is pending, it makes no backup and doesn't migrate. Either way it then fast-forwards main to dev. Pushing a commit that adds a migration therefore applies it to production too. Any change to `ci.yml` itself can't be promoted by the workflow (`GITHUB_TOKEN` may not push workflow files), so Jason merges that commit into main by hand.

Ship a finished feature branch with ./scripts/ship.sh (see the header of that file)

## Architecture

### Route Groups

- `app/(main)/` — All authenticated routes. Auth + approval enforced in `app/(main)/layout.tsx` via `getSession()`. Redirects to `/login` if session is missing or user is not `approved && active`.
- `app/(public)/` — Unauthenticated routes: `/login`, `/auth/verify`, `/request-access`, and mentor-review token pages.
- `app/admin/` — Admin-only panel. `app/admin/page.tsx` checks the session and the users_v2 admin role on the server (redirecting to `/login`), in addition to `proxy.ts`. Admin API routes are protected by `requireAdmin()` in `lib/session.ts`, which requires a valid session JWT with `role === 'admin'` (the legacy `npcollab_admin` cookie fallback has been removed).
- `app/api/` — All API routes. Consistent pattern: `try/catch` wrapping DB calls, `logError('[route-name]', err)` in catch blocks, `NextResponse.json({ error }, { status })` responses.

### Auth Flow

Passwordless magic link plus six-digit code, both in the same email (`lib/login-links.ts`). `/api/auth/request-login` creates a 64-hex token and a code (15 min TTL). `magic_links` stores only `token_hash` (SHA-256) and `code_hash` (HMAC with `ACCESS_COOKIE_SECRET`). Older rows may still hold a plain `token`, which is matched as a fallback. Opening `/auth/verify` never uses the token. The person clicks Continue, which POSTs to `/api/auth/verify`, and the link is consumed atomically (`UPDATE … WHERE used = false AND not expired RETURNING`). The code is checked by `/api/auth/verify-code`: 5 attempts per code, constant-time comparison. Rate limits live in `auth_rate_events`: 5 requests per email and 30 per IP per 15 minutes, plus 30 code attempts per IP. `request-login` always returns the same message, and the real reason for not sending goes to `error_logs`. Sessions are JWT HS256 in the `npcollab_session` httpOnly cookie: 30 days with "Remember this device", otherwise 7 days, and admins always 7 days. `?redirect=` is honoured only for relative paths (`safeRedirect`). Users must be `approved: true && active: true` to receive a link or start a session.

### Database

Neon serverless PostgreSQL. Runtime uses `@neondatabase/serverless` HTTP driver (`lib/db.ts`). `drizzle-kit` CLI uses TCP `pg` driver for migrations. Schema in `lib/schema.ts` — 23 tables. Key tables: `users_v2` (main user table), `magic_links`, `stream_access_grants`, `portfolio_entries`, `mentor_review_tokens`, `page_views`, `site_settings`, `error_logs`.

Schema changes need a reviewed migration. Change `lib/schema.ts`, then add a numbered SQL file in `drizzle/` (generate it with `drizzle-kit generate`, then review it). `drizzle/meta` stops at 0001 because 0002 onwards were written by hand, so a plain `npm run db:generate` in the repo also emits tables that already exist; generate against a refreshed snapshot in a scratch copy, or trim the file. Don't use `db:push` or `drizzle-kit migrate` against shared databases.

Migrations are applied by `scripts/migrate.mjs` in CI, never by hand. It records applied files in the `schema_migrations` table (the first time the runner writes to a database, it records 0000–0015 as a baseline without running them) and runs each unapplied file in filename order, each in its own transaction, stopping at the first failure. Rules for migration files:

- Migrations must be additive and backward compatible with the code currently live. Production is migrated before main moves, so the old code runs against the new schema for a while. Add, never drop or rename in the same release: add the new column or table, ship the code that uses it, and only drop the old one in a later release once nothing reads it.
- New migrations are numbered `.sql` files in `drizzle/`, named `NNNN_short_name.sql` in lower case, with the next unused number.
- Never edit, rename or renumber a migration that has been applied. Write a new migration instead.
- Don't put `BEGIN`/`COMMIT` in a migration file (the runner wraps each file in a transaction), and don't use statements that can't run in a transaction, such as `CREATE INDEX CONCURRENTLY`.
- `DATABASE_URL` for the runner must be a direct connection string (host without `-pooler`).

### Feature Gating

`site_settings` table acts as a key-value feature flag store. `getSiteSetting(key)` is in `lib/sponsors.ts`. Module locks: `module_lock_{slug}`. Stream locks: `stream_lock_{streamSlug}`. Admin toggles these via AdminDashboard → Settings.

### Streams Feature

Clinical learning streams (currently: emergency). Access gated by `canAccessStream(userId, streamSlug)` in `lib/streams.ts`, which checks `stream_access_grants` when the stream is locked. Procedures support Mini-CEX and DOPS assessment forms; submissions stored in `portfolio_entries`. Mentors review via email token links (`mentor_review_tokens`).

### Error Logging

Use `logError(route, err)` from `lib/logger.ts` in all API route catch blocks instead of bare `console.error`. It writes to both the console and the `error_logs` DB table. The last 50 errors are visible in AdminDashboard → Error Logs. The health endpoint is at `/api/health`.

### Email

All emails via Resend (`lib/email.ts`). 5 functions: `sendRequestNotification`, `sendApprovalEmail`, `sendMentoringIntroduction`, `sendContactEmail`, `sendMentorReviewEmail`. From address: `RESEND_FROM_EMAIL` env var.

### Analytics

First-party only. `PageTracker` component (in `app/(main)/layout.tsx`) sends `sendBeacon` payloads to `/api/track/pageview` on visibility change/unload. Tracks: sessionId, path, referrer, scrollDepth, duration, deviceType, browser. Umami analytics script is also injected in root layout.

## Environment Variables

See `.env.example`. Required: `DATABASE_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ADMIN_EMAIL`, `ACCESS_COOKIE_SECRET`, `NEXT_PUBLIC_SITE_URL`.
