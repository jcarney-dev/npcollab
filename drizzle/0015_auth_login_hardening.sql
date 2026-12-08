-- Migration: 0015_auth_login_hardening
-- Magic-link login hardening: hashed link tokens, six-digit codes, and
-- database-backed rate limiting.
--
-- Statements 1–7 are the output of `drizzle-kit generate` for the lib/schema.ts
-- change (generated against a refreshed snapshot, because drizzle/meta stops at
-- 0001 and 0002–0014 were written by hand). Statement 8 is a hand-written
-- backfill so magic_links rows that already exist keep working.
--
-- Additive only: nothing is dropped, and every existing row stays valid.
-- Apply by hand with psql and --single-transaction (see the commit/PR notes).
-- Do not use `drizzle-kit migrate` or `db:push` for this file.

-- 1. Rate-limit event log (one row per login-link request or code attempt)
CREATE TABLE "auth_rate_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"email" text,
	"ip" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);

-- 2. New rows no longer store the plain token
ALTER TABLE "magic_links" ALTER COLUMN "token" DROP NOT NULL;

-- 3–5. Hashed token, hashed code, and code attempt counter
ALTER TABLE "magic_links" ADD COLUMN "token_hash" text;
ALTER TABLE "magic_links" ADD COLUMN "code_hash" text;
ALTER TABLE "magic_links" ADD COLUMN "code_attempts" integer DEFAULT 0 NOT NULL;

-- 6–7. Indexes for the rate-limit window counts
CREATE INDEX "auth_rate_events_kind_email_idx" ON "auth_rate_events" USING btree ("kind","email","created_at");
CREATE INDEX "auth_rate_events_kind_ip_idx" ON "auth_rate_events" USING btree ("kind","ip","created_at");

-- 8. Backfill: hash the tokens of existing rows (SHA-256 hex, the same as
--    lib/login-links.ts hashToken()) so links already sent keep working.
--    The plain `token` values are left in place; see the notes for clearing them later.
UPDATE "magic_links"
SET "token_hash" = encode(sha256(convert_to("token", 'UTF8')), 'hex')
WHERE "token_hash" IS NULL AND "token" IS NOT NULL;

-- 9. One link per token hash
ALTER TABLE "magic_links" ADD CONSTRAINT "magic_links_token_hash_unique" UNIQUE("token_hash");
