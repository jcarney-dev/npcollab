-- Migration: 0018_record_case_log
-- Record space, part 3: a reflective case log.
--
-- Additive only. One new table, its foreign key and its index. Nothing
-- existing is altered or dropped, and the live code never reads or writes
-- this table, so it keeps working against this schema.
--
-- Statements 1–3 are the output of `drizzle-kit generate` for the
-- lib/schema.ts change (generated in a scratch copy and trimmed to this
-- table), so the constraint names match what drizzle-kit expects.
--
-- Applied by scripts/migrate.mjs (one transaction per file). No BEGIN/COMMIT here.

-- 1. Case entries. Rows are private to user_id; the app scopes every query to
--    the signed-in member. One row is a reflection on the member's own
--    learning from practice. It is never a patient record: the app rejects
--    text that looks like a patient identifier before it is saved.
--    standards holds one or more NP standard keys from lib/record-rules.ts
--    (checked in the app). Only title, entry_date and standards are required.
CREATE TABLE "case_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"entry_date" date NOT NULL,
	"setting" text,
	"title" text NOT NULL,
	"summary" text,
	"reflection" text,
	"learning" text,
	"standards" text[] NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "case_entries_title_length" CHECK (char_length("case_entries"."title") BETWEEN 1 AND 200),
	CONSTRAINT "case_entries_setting_length" CHECK ("case_entries"."setting" IS NULL OR char_length("case_entries"."setting") <= 200),
	CONSTRAINT "case_entries_summary_length" CHECK ("case_entries"."summary" IS NULL OR char_length("case_entries"."summary") <= 1500),
	CONSTRAINT "case_entries_reflection_length" CHECK ("case_entries"."reflection" IS NULL OR char_length("case_entries"."reflection") <= 1500),
	CONSTRAINT "case_entries_learning_length" CHECK ("case_entries"."learning" IS NULL OR char_length("case_entries"."learning") <= 1000),
	CONSTRAINT "case_entries_standards_not_empty" CHECK (cardinality("case_entries"."standards") >= 1)
);

-- 2. Foreign key (no cascade, the same as practice_entries.user_id)
ALTER TABLE "case_entries" ADD CONSTRAINT "case_entries_user_id_users_v2_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users_v2"("id") ON DELETE no action ON UPDATE no action;

-- 3. Per-member listing by date (list, registration-year coverage, exports)
CREATE INDEX "case_entries_user_entry_date_idx" ON "case_entries" USING btree ("user_id","entry_date");
