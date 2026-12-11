-- Migration: 0017_record_practice
-- Record space, part 2: practice hours, an NP-specific flag on CPD entries,
-- and a self-declared registration status on users_v2.
--
-- Additive only. One new table and its index, and two new columns. Nothing
-- existing is altered or dropped. The live code never reads or writes the new
-- columns: np_specific has a default and np_status is nullable, so its inserts
-- and updates keep working against this schema.
--
-- Applied by scripts/migrate.mjs (one transaction per file). No BEGIN/COMMIT here.

-- 1. Practice entries. Rows are private to user_id; the app scopes every query
--    to the signed-in member. One row is a period of practice (start and end
--    dates, inclusive) with the total hours worked in it.
CREATE TABLE "practice_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"workplace" text NOT NULL,
	"role" text NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"hours" numeric(7, 1) NOT NULL,
	"category" text NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "practice_entries_workplace_length" CHECK (char_length("practice_entries"."workplace") BETWEEN 1 AND 200),
	CONSTRAINT "practice_entries_role_length" CHECK (char_length("practice_entries"."role") BETWEEN 1 AND 200),
	CONSTRAINT "practice_entries_period_order" CHECK ("practice_entries"."period_end" >= "practice_entries"."period_start"),
	CONSTRAINT "practice_entries_hours_range" CHECK ("practice_entries"."hours" > 0 AND "practice_entries"."hours" <= 10000),
	CONSTRAINT "practice_entries_category" CHECK ("practice_entries"."category" IN ('general', 'advanced')),
	CONSTRAINT "practice_entries_notes_length" CHECK ("practice_entries"."notes" IS NULL OR char_length("practice_entries"."notes") <= 1000)
);

-- 2. Foreign key (no cascade, the same as cpd_entries.user_id)
ALTER TABLE "practice_entries" ADD CONSTRAINT "practice_entries_user_id_users_v2_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users_v2"("id") ON DELETE no action ON UPDATE no action;

-- 3. Per-member listing and the recency/endorsement window sums
CREATE INDEX "practice_entries_user_period_end_idx" ON "practice_entries" USING btree ("user_id","period_end");

-- 4. CPD entries: the member's own flag that an activity counts towards the
--    10 additional NP hours. Existing rows (and module entries) get false.
--    A constant default on Postgres 11+ doesn't rewrite the table.
ALTER TABLE "cpd_entries" ADD COLUMN "np_specific" boolean DEFAULT false NOT NULL;

-- 5. Self-declared registration status. NULL until the member sets it on
--    /profile/edit. This is separate from np_endorsement, which holds the
--    clinical area and is left as it is.
ALTER TABLE "users_v2" ADD COLUMN "np_status" text;
ALTER TABLE "users_v2" ADD CONSTRAINT "users_v2_np_status_values" CHECK ("users_v2"."np_status" IS NULL OR "users_v2"."np_status" IN ('endorsed_np', 'np_student_or_transitional', 'rn_working_towards', 'other'));
