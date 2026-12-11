// CPD entries (Record space): validation, queries and the module-pass write.
//
// Every query here takes the user id as an argument and filters on it. Callers
// must pass the id from the session (previewSpacesUser() or getSession()),
// never a value from the request.
//
// Entry contents (titles, notes, providers) are never logged: use
// logCpdError(), which keeps only the database error code.

import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from './db';
import { cpdEntries, moduleCompletions } from './schema';
import { logError } from './logger';
import {
  ACTIVITY_TYPES,
  HOURS_MAX,
  NOTES_MAX,
  PROVIDER_MAX,
  TITLE_MAX,
  type CpdFormErrors,
  type CpdFormValues,
} from './cpd-shared';
import { RECORD_TIME_ZONE, registrationYearOf, registrationYearRange, todayIso } from './record-rules';

// ── Logging ─────────────────────────────────────────────────────────────────

/**
 * Logs a failure without entry contents. Drizzle's query errors include the
 * query parameters in their message, so the original error is never passed
 * on; only its Postgres error code (for example 23514) is kept.
 */
export async function logCpdError(route: string, err: unknown): Promise<void> {
  const cause = (err as { cause?: unknown })?.cause ?? err;
  const code = (cause as { code?: unknown })?.code;
  const safe = new Error(typeof code === 'string' ? `CPD operation failed, code ${code}` : 'CPD operation failed');
  safe.stack = undefined;
  await logError(route, safe);
}

// ── Validation ──────────────────────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Reads a form field as a string; anything else (a file, missing) is ''. */
export function field(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === 'string' ? v : '';
}

/** Trims, normalises line endings and removes control characters other than newlines and tabs. */
export function clean(value: string, multiline = false): string {
  const v = value.replace(/\r\n?/g, '\n');
  const stripped = multiline
    ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    : v.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return stripped.trim();
}

export function isRealDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export interface ValidCpdInput {
  title: string;
  activityType: string;
  activityDate: string;
  hours: string;
  provider: string | null;
  notes: string | null;
  /** The checkbox as submitted. The action decides whether it is used. */
  npSpecific: boolean;
}

export type CpdValidation =
  | { ok: true; input: ValidCpdInput; values: CpdFormValues }
  | { ok: false; errors: CpdFormErrors; values: CpdFormValues };

/** Server-side validation of the entry form. */
export function validateCpdForm(formData: FormData): CpdValidation {
  const values: CpdFormValues = {
    title:        clean(field(formData, 'title')),
    activityType: clean(field(formData, 'activityType')),
    activityDate: clean(field(formData, 'activityDate')),
    hours:        clean(field(formData, 'hours')),
    provider:     clean(field(formData, 'provider')),
    notes:        clean(field(formData, 'notes'), true),
    npSpecific:   field(formData, 'npSpecific') === 'on',
  };
  const errors: CpdFormErrors = {};

  if (!values.title) errors.title = 'Enter a title.';
  else if (values.title.length > TITLE_MAX) errors.title = `Keep the title to ${TITLE_MAX} characters or fewer.`;

  if (!ACTIVITY_TYPES.some(t => t.value === values.activityType)) {
    errors.activityType = 'Choose an activity type.';
  }

  if (!values.activityDate) errors.activityDate = 'Enter the date of the activity.';
  else if (!isRealDate(values.activityDate)) errors.activityDate = 'Enter a valid date.';
  else if (values.activityDate > todayIso()) errors.activityDate = 'The date can’t be in the future.';
  else if (values.activityDate < '2000-01-01') errors.activityDate = 'Enter a date from 2000 onwards.';

  let hours = '';
  if (!values.hours) {
    errors.hours = 'Enter the hours.';
  } else if (!/^\d{1,3}(\.\d{1,2})?$/.test(values.hours)) {
    errors.hours = 'Enter hours as a number with up to two decimal places, for example 1.5.';
  } else {
    const n = Number(values.hours);
    if (!(n > 0) || n > HOURS_MAX) errors.hours = `Hours must be more than 0 and no more than ${HOURS_MAX}.`;
    else hours = n.toFixed(2);
  }

  if (values.provider.length > PROVIDER_MAX) {
    errors.provider = `Keep the provider to ${PROVIDER_MAX} characters or fewer.`;
  }
  if (values.notes.length > NOTES_MAX) {
    errors.notes = `Keep notes to ${NOTES_MAX} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors, values };

  return {
    ok: true,
    values,
    input: {
      title:        values.title,
      activityType: values.activityType,
      activityDate: values.activityDate,
      hours,
      provider:     values.provider || null,
      notes:        values.notes || null,
      npSpecific:   values.npSpecific,
    },
  };
}

// ── Reads ───────────────────────────────────────────────────────────────────

const listColumns = {
  id:           cpdEntries.id,
  title:        cpdEntries.title,
  activityType: cpdEntries.activityType,
  activityDate: cpdEntries.activityDate,
  hours:        cpdEntries.hours,
  provider:     cpdEntries.provider,
  notes:        cpdEntries.notes,
  source:       cpdEntries.source,
  npSpecific:   cpdEntries.npSpecific,
};

export type CpdListEntry = {
  id: string;
  title: string;
  activityType: string;
  activityDate: string;
  hours: string;
  provider: string | null;
  notes: string | null;
  source: string;
  npSpecific: boolean;
};

function inYear(userId: string, year: number) {
  const { start, end } = registrationYearRange(year);
  return and(
    eq(cpdEntries.userId, userId),
    gte(cpdEntries.activityDate, start),
    lte(cpdEntries.activityDate, end),
  );
}

/** Entries in a registration year, newest first. */
export async function listEntriesForYear(userId: string, year: number): Promise<CpdListEntry[]> {
  return db
    .select(listColumns)
    .from(cpdEntries)
    .where(inYear(userId, year))
    .orderBy(desc(cpdEntries.activityDate), desc(cpdEntries.createdAt));
}

/** Entries in a registration year, oldest first (for exports). */
export async function listEntriesForExport(userId: string, year: number): Promise<CpdListEntry[]> {
  return db
    .select(listColumns)
    .from(cpdEntries)
    .where(inYear(userId, year))
    .orderBy(asc(cpdEntries.activityDate), asc(cpdEntries.createdAt));
}

/** The most recent entries across all years. */
export async function latestEntries(userId: string, limit: number): Promise<CpdListEntry[]> {
  return db
    .select(listColumns)
    .from(cpdEntries)
    .where(eq(cpdEntries.userId, userId))
    .orderBy(desc(cpdEntries.activityDate), desc(cpdEntries.createdAt))
    .limit(limit);
}

/** Total hours in a registration year, summed in SQL (numeric, no float drift). */
export async function totalHoursForYear(userId: string, year: number): Promise<string> {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${cpdEntries.hours}), 0)::text` })
    .from(cpdEntries)
    .where(inYear(userId, year));
  return row?.total ?? '0';
}

/** Hours in a registration year that the member flagged as NP-specific. */
export async function npSpecificHoursForYear(userId: string, year: number): Promise<string> {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${cpdEntries.hours}), 0)::text` })
    .from(cpdEntries)
    .where(and(inYear(userId, year), eq(cpdEntries.npSpecific, true)));
  return row?.total ?? '0';
}

/** Registration years the member has entries in, plus the current one, newest first. */
export async function registrationYearsWithEntries(userId: string): Promise<number[]> {
  const [row] = await db
    .select({ earliest: sql<string | null>`min(${cpdEntries.activityDate})::text` })
    .from(cpdEntries)
    .where(eq(cpdEntries.userId, userId));
  const current = registrationYearOf(todayIso());
  const first = row?.earliest ? Math.min(registrationYearOf(row.earliest), current) : current;
  const years: number[] = [];
  for (let y = current; y >= first; y--) years.push(y);
  return years;
}

/** One of the member's manual entries, or null (also null for module entries). */
export async function getManualEntry(userId: string, id: string): Promise<CpdListEntry | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select(listColumns)
    .from(cpdEntries)
    .where(and(eq(cpdEntries.id, id), eq(cpdEntries.userId, userId), eq(cpdEntries.source, 'manual')))
    .limit(1);
  return row ?? null;
}

// ── Writes ──────────────────────────────────────────────────────────────────

/**
 * Inserts a manual entry. npSpecific is what to store: the caller passes
 * false unless the member is an endorsed NP (the only ones shown the box).
 */
export async function createManualEntry(userId: string, input: ValidCpdInput, npSpecific: boolean): Promise<void> {
  await db.insert(cpdEntries).values({
    userId,
    title:        input.title,
    activityType: input.activityType,
    activityDate: input.activityDate,
    hours:        input.hours,
    provider:     input.provider,
    notes:        input.notes,
    npSpecific,
    source:       'manual',
  });
}

/**
 * Updates a manual entry. Returns false if no entry of this user's matched.
 * npSpecific undefined leaves the stored flag as it is (members who aren't
 * endorsed NPs don't see the box, so their edits mustn't clear it).
 */
export async function updateManualEntry(
  userId: string,
  id: string,
  input: ValidCpdInput,
  npSpecific: boolean | undefined,
): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await db
    .update(cpdEntries)
    .set({
      title:        input.title,
      activityType: input.activityType,
      activityDate: input.activityDate,
      hours:        input.hours,
      provider:     input.provider,
      notes:        input.notes,
      ...(npSpecific === undefined ? {} : { npSpecific }),
      updatedAt:    new Date(),
    })
    .where(and(eq(cpdEntries.id, id), eq(cpdEntries.userId, userId), eq(cpdEntries.source, 'manual')))
    .returning({ id: cpdEntries.id });
  return rows.length > 0;
}

/** Deletes one of the member's entries (manual or module). Returns false if none matched. */
export async function deleteEntry(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await db
    .delete(cpdEntries)
    .where(and(eq(cpdEntries.id, id), eq(cpdEntries.userId, userId)))
    .returning({ id: cpdEntries.id });
  return rows.length > 0;
}

/**
 * Records a first pass of a module quiz: the module_completions row and its
 * 'module' CPD entry, in one transaction.
 *
 * Idempotent. A per-user, per-module advisory lock serialises concurrent
 * submissions, and the completion is only inserted if the member has no
 * passed completion for the module yet, so a retry or double submit creates
 * neither a second completion nor a second entry. The UNIQUE
 * module_completion_id with ON CONFLICT DO NOTHING is a second guard.
 *
 * Returns the member's passed completion id for the module, and whether this
 * call created it.
 */
export async function recordModulePass(args: {
  userId: string;
  moduleSlug: string;
  moduleName: string;
  quizScore: number;
}): Promise<{ completionId: string | null; firstPass: boolean }> {
  const { userId, moduleSlug, moduleName, quizScore } = args;
  const newId = crypto.randomUUID();
  const lockKey = `module_pass:${userId}:${moduleSlug}`;

  const [, , passedRows] = await db.batch([
    db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}::text, 0))`),
    db.execute(sql`
      WITH ins AS (
        INSERT INTO module_completions (id, user_id, module_slug, module_name, quiz_score, passed, cpd_hours)
        SELECT ${newId}::uuid, ${userId}::uuid, ${moduleSlug}::text, ${moduleName}::text, ${quizScore}::integer, true, 1.00
        WHERE NOT EXISTS (
          SELECT 1 FROM module_completions
          WHERE user_id = ${userId}::uuid AND module_slug = ${moduleSlug}::text AND passed = true
        )
        RETURNING id, user_id, module_name, completed_at, cpd_hours
      )
      INSERT INTO cpd_entries
        (user_id, title, activity_type, activity_date, hours, provider, source, module_completion_id, created_at, updated_at)
      SELECT
        user_id,
        left(module_name, 200),
        'online_learning',
        (completed_at AT TIME ZONE 'UTC' AT TIME ZONE ${RECORD_TIME_ZONE}::text)::date,
        cpd_hours,
        'NPCollab',
        'module',
        id,
        completed_at,
        completed_at
      FROM ins
      WHERE cpd_hours > 0 AND cpd_hours <= 100 AND char_length(module_name) > 0
      ON CONFLICT (module_completion_id) DO NOTHING
    `),
    db
      .select({ id: moduleCompletions.id })
      .from(moduleCompletions)
      .where(
        and(
          eq(moduleCompletions.userId, userId),
          eq(moduleCompletions.moduleSlug, moduleSlug),
          eq(moduleCompletions.passed, true),
        ),
      )
      .orderBy(desc(moduleCompletions.completedAt))
      .limit(1),
  ]);

  const completionId = passedRows[0]?.id ?? null;
  return { completionId, firstPass: completionId === newId };
}
