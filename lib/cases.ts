// Reflective case log (Record space): validation and queries.
//
// Every query here takes the user id as an argument and filters on it. Callers
// must pass the id from the session (previewSpacesUser()), never a value from
// the request.
//
// Entry text is never logged: use logCaseError(), which keeps only the
// database error code. Validation errors name the field and the kind of
// problem, never the text that caused it.

import { and, arrayContains, asc, desc, eq, gte, lte } from 'drizzle-orm';
import { db } from './db';
import { caseEntries } from './schema';
import { logError } from './logger';
import { clean, field, isRealDate, isUuid } from './cpd';
import { findIdentifier, identifierError } from './case-privacy';
import {
  CASE_MIN_DATE,
  CASE_TEXT_FIELDS,
  orderedStandards,
  type CaseFormErrors,
  type CaseFormValues,
} from './cases-shared';
import { isNpStandardKey, registrationYearRange, todayIso } from './record-rules';

// ── Logging ─────────────────────────────────────────────────────────────────

/**
 * Logs a failure without entry contents. Drizzle's query errors include the
 * query parameters in their message, so the original error is never passed
 * on; only its Postgres error code (for example 23514) is kept.
 */
export async function logCaseError(route: string, err: unknown): Promise<void> {
  const cause = (err as { cause?: unknown })?.cause ?? err;
  const code = (cause as { code?: unknown })?.code;
  const safe = new Error(typeof code === 'string' ? `Case log operation failed, code ${code}` : 'Case log operation failed');
  safe.stack = undefined;
  await logError(route, safe);
}

// ── Validation ──────────────────────────────────────────────────────────────

export interface ValidCaseInput {
  entryDate: string;
  title: string;
  setting: string | null;
  summary: string | null;
  reflection: string | null;
  learning: string | null;
  standards: string[];
}

export type CaseValidation =
  | { ok: true; input: ValidCaseInput; values: CaseFormValues }
  | { ok: false; errors: CaseFormErrors; values: CaseFormValues; identifierFound: boolean };

/** Server-side validation of the case form, including the identifier screen. */
export function validateCaseForm(formData: FormData): CaseValidation {
  const submittedStandards = formData.getAll('standards').filter((v): v is string => typeof v === 'string');
  const values: CaseFormValues = {
    entryDate:  clean(field(formData, 'entryDate')),
    title:      clean(field(formData, 'title')),
    setting:    clean(field(formData, 'setting')),
    summary:    clean(field(formData, 'summary'), true),
    reflection: clean(field(formData, 'reflection'), true),
    learning:   clean(field(formData, 'learning'), true),
    standards:  orderedStandards(submittedStandards),
  };
  const errors: CaseFormErrors = {};
  let identifierFound = false;

  if (!values.entryDate) errors.entryDate = 'Enter the date.';
  else if (!isRealDate(values.entryDate)) errors.entryDate = 'Enter a valid date.';
  else if (values.entryDate > todayIso()) errors.entryDate = 'The date can’t be in the future.';
  else if (values.entryDate < CASE_MIN_DATE) errors.entryDate = 'Enter a date from 2000 onwards.';

  for (const f of CASE_TEXT_FIELDS) {
    const value = values[f.name];
    if (f.name === 'title' && !value) {
      errors.title = 'Enter a title.';
      continue;
    }
    if (value.length > f.max) {
      errors[f.name] = `Keep the ${f.label.toLowerCase()} to ${f.max.toLocaleString('en-AU')} characters or fewer.`;
      continue;
    }
    const kind = findIdentifier(value);
    if (kind) {
      errors[f.name] = identifierError(f.label, kind);
      identifierFound = true;
    }
  }

  if (submittedStandards.some(s => !isNpStandardKey(s))) {
    errors.standards = 'Choose from the standards listed.';
  } else if (values.standards.length === 0) {
    errors.standards = 'Choose at least one standard.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors, values, identifierFound };

  return {
    ok: true,
    values,
    input: {
      entryDate:  values.entryDate,
      title:      values.title,
      setting:    values.setting || null,
      summary:    values.summary || null,
      reflection: values.reflection || null,
      learning:   values.learning || null,
      standards:  values.standards,
    },
  };
}

// ── Reads ───────────────────────────────────────────────────────────────────

const listColumns = {
  id:         caseEntries.id,
  entryDate:  caseEntries.entryDate,
  title:      caseEntries.title,
  setting:    caseEntries.setting,
  summary:    caseEntries.summary,
  reflection: caseEntries.reflection,
  learning:   caseEntries.learning,
  standards:  caseEntries.standards,
};

export type CaseListEntry = {
  id: string;
  entryDate: string;
  title: string;
  setting: string | null;
  summary: string | null;
  reflection: string | null;
  learning: string | null;
  standards: string[];
};

function ownEntries(userId: string, standard: string | null) {
  return standard
    ? and(eq(caseEntries.userId, userId), arrayContains(caseEntries.standards, [standard]))
    : eq(caseEntries.userId, userId);
}

/** The member's entries, newest first, optionally only those mapped to one standard. */
export async function listCaseEntries(userId: string, standard: string | null = null): Promise<CaseListEntry[]> {
  return db
    .select(listColumns)
    .from(caseEntries)
    .where(ownEntries(userId, standard))
    .orderBy(desc(caseEntries.entryDate), desc(caseEntries.createdAt));
}

/** The member's entries, oldest first (for exports), optionally for one standard. */
export async function listCaseEntriesForExport(userId: string, standard: string | null = null): Promise<CaseListEntry[]> {
  return db
    .select(listColumns)
    .from(caseEntries)
    .where(ownEntries(userId, standard))
    .orderBy(asc(caseEntries.entryDate), asc(caseEntries.createdAt));
}

/** Standards of each entry dated within a registration year (for the coverage summary). */
export async function caseStandardsForYear(userId: string, year: number): Promise<{ standards: string[] }[]> {
  const { start, end } = registrationYearRange(year);
  return db
    .select({ standards: caseEntries.standards })
    .from(caseEntries)
    .where(and(eq(caseEntries.userId, userId), gte(caseEntries.entryDate, start), lte(caseEntries.entryDate, end)));
}

/** One of the member's entries, or null. */
export async function getCaseEntry(userId: string, id: string): Promise<CaseListEntry | null> {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select(listColumns)
    .from(caseEntries)
    .where(and(eq(caseEntries.id, id), eq(caseEntries.userId, userId)))
    .limit(1);
  return row ?? null;
}

// ── Writes ──────────────────────────────────────────────────────────────────

export async function createCaseEntry(userId: string, input: ValidCaseInput): Promise<void> {
  await db.insert(caseEntries).values({ userId, ...input });
}

/** Updates one of the member's entries. Returns false if none matched. */
export async function updateCaseEntry(userId: string, id: string, input: ValidCaseInput): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await db
    .update(caseEntries)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(caseEntries.id, id), eq(caseEntries.userId, userId)))
    .returning({ id: caseEntries.id });
  return rows.length > 0;
}

/** Deletes one of the member's entries. Returns false if none matched. */
export async function deleteCaseEntry(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await db
    .delete(caseEntries)
    .where(and(eq(caseEntries.id, id), eq(caseEntries.userId, userId)))
    .returning({ id: caseEntries.id });
  return rows.length > 0;
}
