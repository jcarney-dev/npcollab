// Practice entries (Record space): validation and queries.
//
// Every query here takes the user id as an argument and filters on it. Callers
// must pass the id from the session (previewSpacesUser()), never a value from
// the request.
//
// Entry contents (workplaces, roles, notes) are never logged: use
// logPracticeError(), which keeps only the database error code.

import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from './db';
import { practiceEntries } from './schema';
import { logError } from './logger';
import { clean, field, isRealDate, isUuid } from './cpd';
import {
  PRACTICE_CATEGORIES,
  PRACTICE_HOURS_MAX,
  PRACTICE_MIN_DATE,
  PRACTICE_NOTES_MAX,
  ROLE_MAX,
  WORKPLACE_MAX,
  inclusiveDays,
  type PracticeFormErrors,
  type PracticeFormValues,
} from './practice-shared';
import { todayIso } from './record-rules';

// ── Logging ─────────────────────────────────────────────────────────────────

/**
 * Logs a failure without entry contents. Drizzle's query errors include the
 * query parameters in their message, so the original error is never passed
 * on; only its Postgres error code (for example 23514) is kept.
 */
export async function logPracticeError(route: string, err: unknown): Promise<void> {
  const cause = (err as { cause?: unknown })?.cause ?? err;
  const code = (cause as { code?: unknown })?.code;
  const safe = new Error(typeof code === 'string' ? `Practice operation failed, code ${code}` : 'Practice operation failed');
  safe.stack = undefined;
  await logError(route, safe);
}

// ── Validation ──────────────────────────────────────────────────────────────

export interface ValidPracticeInput {
  workplace: string;
  role: string;
  periodStart: string;
  periodEnd: string;
  hours: string;
  category: string;
  notes: string | null;
}

export type PracticeValidation =
  | { ok: true; input: ValidPracticeInput; values: PracticeFormValues }
  | { ok: false; errors: PracticeFormErrors; values: PracticeFormValues };

function checkDate(value: string, what: string, today: string): string | undefined {
  if (!value) return `Enter the ${what} date.`;
  if (!isRealDate(value)) return 'Enter a valid date.';
  if (value > today) return 'The date can’t be in the future.';
  if (value < PRACTICE_MIN_DATE) return 'Enter a date from 1970 onwards.';
  return undefined;
}

/** Server-side validation of the practice form. */
export function validatePracticeForm(formData: FormData): PracticeValidation {
  const values: PracticeFormValues = {
    workplace:   clean(field(formData, 'workplace')),
    role:        clean(field(formData, 'role')),
    periodStart: clean(field(formData, 'periodStart')),
    periodEnd:   clean(field(formData, 'periodEnd')),
    hours:       clean(field(formData, 'hours')),
    category:    clean(field(formData, 'category')),
    notes:       clean(field(formData, 'notes'), true),
  };
  const errors: PracticeFormErrors = {};
  const today = todayIso();

  if (!values.workplace) errors.workplace = 'Enter the workplace.';
  else if (values.workplace.length > WORKPLACE_MAX) errors.workplace = `Keep the workplace to ${WORKPLACE_MAX} characters or fewer.`;

  if (!values.role) errors.role = 'Enter your role.';
  else if (values.role.length > ROLE_MAX) errors.role = `Keep the role to ${ROLE_MAX} characters or fewer.`;

  const startError = checkDate(values.periodStart, 'start', today);
  if (startError) errors.periodStart = startError;
  const endError = checkDate(values.periodEnd, 'end', today);
  if (endError) errors.periodEnd = endError;
  if (!startError && !endError && values.periodEnd < values.periodStart) {
    errors.periodEnd = 'The end date can’t be before the start date.';
  }

  if (!PRACTICE_CATEGORIES.some(c => c.value === values.category)) {
    errors.category = 'Choose a category.';
  }

  let hours = '';
  if (!values.hours) {
    errors.hours = 'Enter the total hours worked.';
  } else if (!/^\d{1,5}(\.\d)?$/.test(values.hours)) {
    errors.hours = 'Enter hours as a number with up to one decimal place, for example 37.5.';
  } else {
    const n = Number(values.hours);
    if (!(n > 0) || n > PRACTICE_HOURS_MAX) {
      errors.hours = `Hours must be more than 0 and no more than ${PRACTICE_HOURS_MAX.toLocaleString('en-AU')}.`;
    } else if (!errors.periodStart && !errors.periodEnd) {
      // A period can't hold more hours than it has (24 a day).
      const days = inclusiveDays(values.periodStart, values.periodEnd);
      if (n > days * 24) {
        errors.hours = `That is more hours than the period has (${days} ${days === 1 ? 'day' : 'days'}). Check the hours and dates.`;
      }
    }
    if (!errors.hours) hours = n.toFixed(1);
  }

  if (values.notes.length > PRACTICE_NOTES_MAX) {
    errors.notes = `Keep notes to ${PRACTICE_NOTES_MAX} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors, values };

  return {
    ok: true,
    values,
    input: {
      workplace:   values.workplace,
      role:        values.role,
      periodStart: values.periodStart,
      periodEnd:   values.periodEnd,
      hours,
      category:    values.category,
      notes:       values.notes || null,
    },
  };
}

// ── Reads ───────────────────────────────────────────────────────────────────

const listColumns = {
  id:          practiceEntries.id,
  workplace:   practiceEntries.workplace,
  role:        practiceEntries.role,
  periodStart: practiceEntries.periodStart,
  periodEnd:   practiceEntries.periodEnd,
  hours:       practiceEntries.hours,
  category:    practiceEntries.category,
  notes:       practiceEntries.notes,
};

export type PracticeListEntry = {
  id: string;
  workplace: string;
  role: string;
  periodStart: string;
  periodEnd: string;
  hours: string;
  category: string;
  notes: string | null;
};

/** All of the member's entries, most recent period first. */
export async function listPracticeEntries(userId: string): Promise<PracticeListEntry[]> {
  return db
    .select(listColumns)
    .from(practiceEntries)
    .where(eq(practiceEntries.userId, userId))
    .orderBy(desc(practiceEntries.periodEnd), desc(practiceEntries.periodStart), desc(practiceEntries.createdAt));
}

/** All of the member's entries, oldest period first (for exports). */
export async function listPracticeEntriesForExport(userId: string): Promise<PracticeListEntry[]> {
  return db
    .select(listColumns)
    .from(practiceEntries)
    .where(eq(practiceEntries.userId, userId))
    .orderBy(asc(practiceEntries.periodStart), asc(practiceEntries.periodEnd), asc(practiceEntries.createdAt));
}

export interface PracticeWindowRow {
  periodStart: string;
  periodEnd: string;
  hours: string;
  category: string;
}

/** Entries whose period ends on or after `from`, for the window cards. */
export async function practicePeriodsEndingFrom(userId: string, from: string): Promise<PracticeWindowRow[]> {
  return db
    .select({
      periodStart: practiceEntries.periodStart,
      periodEnd:   practiceEntries.periodEnd,
      hours:       practiceEntries.hours,
      category:    practiceEntries.category,
    })
    .from(practiceEntries)
    .where(and(eq(practiceEntries.userId, userId), gte(practiceEntries.periodEnd, from)));
}

/** Total hours by category across all entries, summed in SQL (numeric). */
export async function practiceTotalsByCategory(userId: string): Promise<{ general: string; advanced: string; all: string }> {
  const rows = await db
    .select({
      category: practiceEntries.category,
      total:    sql<string>`coalesce(sum(${practiceEntries.hours}), 0)::text`,
    })
    .from(practiceEntries)
    .where(eq(practiceEntries.userId, userId))
    .groupBy(practiceEntries.category);
  const general = rows.find(r => r.category === 'general')?.total ?? '0';
  const advanced = rows.find(r => r.category === 'advanced')?.total ?? '0';
  return { general, advanced, all: (Number(general) + Number(advanced)).toFixed(1) };
}

/** One of the member's entries, or null. */
export async function getPracticeEntry(userId: string, id: string): Promise<PracticeListEntry | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select(listColumns)
    .from(practiceEntries)
    .where(and(eq(practiceEntries.id, id), eq(practiceEntries.userId, userId)))
    .limit(1);
  return row ?? null;
}

// ── Writes ──────────────────────────────────────────────────────────────────

export async function createPracticeEntry(userId: string, input: ValidPracticeInput): Promise<void> {
  await db.insert(practiceEntries).values({
    userId,
    workplace:   input.workplace,
    role:        input.role,
    periodStart: input.periodStart,
    periodEnd:   input.periodEnd,
    hours:       input.hours,
    category:    input.category,
    notes:       input.notes,
  });
}

/** Updates one of the member's entries. Returns false if none matched. */
export async function updatePracticeEntry(userId: string, id: string, input: ValidPracticeInput): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await db
    .update(practiceEntries)
    .set({
      workplace:   input.workplace,
      role:        input.role,
      periodStart: input.periodStart,
      periodEnd:   input.periodEnd,
      hours:       input.hours,
      category:    input.category,
      notes:       input.notes,
      updatedAt:   new Date(),
    })
    .where(and(eq(practiceEntries.id, id), eq(practiceEntries.userId, userId)))
    .returning({ id: practiceEntries.id });
  return rows.length > 0;
}

/** Deletes one of the member's entries. Returns false if none matched. */
export async function deletePracticeEntry(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await db
    .delete(practiceEntries)
    .where(and(eq(practiceEntries.id, id), eq(practiceEntries.userId, userId)))
    .returning({ id: practiceEntries.id });
  return rows.length > 0;
}
