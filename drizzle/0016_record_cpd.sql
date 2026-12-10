-- Migration: 0016_record_cpd
-- Record space, CPD only: a per-member CPD log.
--
-- Additive only. One new table, its index, and a one-off backfill from
-- module_completions. Nothing existing is altered or dropped, so the code that
-- is live now keeps working against this schema.
--
-- Applied by scripts/migrate.mjs (one transaction per file). No BEGIN/COMMIT here.

-- 1. CPD entries. Rows are private to user_id; the app scopes every query to
--    the signed-in member. source = 'module' rows are written when a module
--    quiz is passed and point at that completion (UNIQUE, so one entry per
--    completion; NULLs are allowed for manual entries).
--    Statements 1–4 are the output of `drizzle-kit generate` for the
--    lib/schema.ts change (generated in a scratch copy and trimmed to this
--    table), so the constraint names match what drizzle-kit expects.
CREATE TABLE "cpd_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"activity_type" text NOT NULL,
	"activity_date" date NOT NULL,
	"hours" numeric(5, 2) NOT NULL,
	"provider" text,
	"notes" text,
	"source" text NOT NULL,
	"module_completion_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "cpd_entries_module_completion_id_unique" UNIQUE("module_completion_id"),
	CONSTRAINT "cpd_entries_hours_range" CHECK ("cpd_entries"."hours" > 0 AND "cpd_entries"."hours" <= 100),
	CONSTRAINT "cpd_entries_notes_length" CHECK ("cpd_entries"."notes" IS NULL OR char_length("cpd_entries"."notes") <= 1000),
	CONSTRAINT "cpd_entries_title_length" CHECK (char_length("cpd_entries"."title") BETWEEN 1 AND 200),
	CONSTRAINT "cpd_entries_provider_length" CHECK ("cpd_entries"."provider" IS NULL OR char_length("cpd_entries"."provider") <= 200),
	CONSTRAINT "cpd_entries_source" CHECK ("cpd_entries"."source" IN ('manual', 'module'))
);

-- 2–3. Foreign keys (no cascade, the same as module_completions.user_id)
ALTER TABLE "cpd_entries" ADD CONSTRAINT "cpd_entries_user_id_users_v2_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users_v2"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "cpd_entries" ADD CONSTRAINT "cpd_entries_module_completion_id_module_completions_id_fk" FOREIGN KEY ("module_completion_id") REFERENCES "public"."module_completions"("id") ON DELETE no action ON UPDATE no action;

-- 4. Per-member listing by date (overview, registration-year filter, exports)
CREATE INDEX "cpd_entries_user_date_idx" ON "cpd_entries" USING btree ("user_id","activity_date");

-- 5. Backfill: one 'module' entry per member per module, from the member's
--    earliest passed completion of that module (DISTINCT ON ordered by
--    completed_at). Later passes of the same module get no entry, the same
--    rule the live quiz-pass code follows.
--    - completed_at is a timestamp without time zone holding UTC (the database
--      time zone is GMT), so it is converted to Australia/Sydney before taking
--      the date. Otherwise a pass early on 1 June (Sydney) would land in the
--      previous registration year.
--    - Rows that would break a constraint above are left out before the
--      earliest pass is chosen (hours outside 0–100, blank module name); the
--      module name is cut to 200 characters.
--    - ON CONFLICT makes a second run insert nothing.
INSERT INTO "cpd_entries"
	("user_id", "title", "activity_type", "activity_date", "hours", "provider", "source", "module_completion_id", "created_at", "updated_at")
SELECT
	first_pass."user_id",
	left(first_pass."module_name", 200),
	'online_learning',
	(first_pass."completed_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Australia/Sydney')::date,
	first_pass."cpd_hours",
	'NPCollab',
	'module',
	first_pass."id",
	first_pass."completed_at",
	first_pass."completed_at"
FROM (
	SELECT DISTINCT ON (mc."user_id", mc."module_slug")
		mc."id", mc."user_id", mc."module_name", mc."completed_at", mc."cpd_hours"
	FROM "module_completions" mc
	WHERE mc."passed" = true
		AND mc."cpd_hours" > 0
		AND mc."cpd_hours" <= 100
		AND char_length(mc."module_name") > 0
	ORDER BY mc."user_id", mc."module_slug", mc."completed_at" ASC, mc."id" ASC
) AS first_pass
ON CONFLICT ("module_completion_id") DO NOTHING;
