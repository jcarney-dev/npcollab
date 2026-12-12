// CV export: gathers the member's existing Record data for the chosen
// sections. Nothing is stored. Every query is scoped to the user id from the
// session (previewSpacesUser()), never a value from the request.

import { eq } from 'drizzle-orm';
import { db } from './db';
import { usersV2 } from './schema';
import { logError } from './logger';
import { toNpStatus, type NpStatus } from './np-status';
import { listEntriesForExport, npSpecificHoursForYear, totalHoursForYear, type CpdListEntry } from './cpd';
import { listPracticeEntriesForExport, practiceTotalsByCategory, type PracticeListEntry } from './practice';
import { listCaseEntriesForExport, type CaseListEntry } from './cases';
import { currentRegistrationYear } from './record-rules';
import type { CvSelection } from './cv-shared';

/** Logs a failure with only the database error code (no member data). */
export async function logCvError(route: string, err: unknown): Promise<void> {
  const cause = (err as { cause?: unknown })?.cause ?? err;
  const code = (cause as { code?: unknown })?.code;
  const safe = new Error(typeof code === 'string' ? `CV export failed, code ${code}` : 'CV export failed');
  safe.stack = undefined;
  await logError(route, safe);
}

export interface CvProfile {
  name: string;
  npStatus: NpStatus | null;
  specialtyArea: string | null;
  employer: string | null;
}

export interface CvCpdYear {
  year: number;
  total: string;
  npSpecific: string;
  entries: CpdListEntry[];
}

export interface CvData {
  profile: CvProfile | null;
  practice: { entries: PracticeListEntry[]; totals: { general: string; advanced: string; all: string } } | null;
  /** Current registration year first, then the previous one. */
  cpd: CvCpdYear[] | null;
  cases: CaseListEntry[] | null;
}

export async function cvProfile(userId: string): Promise<CvProfile | null> {
  const [row] = await db
    .select({
      name:          usersV2.name,
      npStatus:      usersV2.npStatus,
      specialtyArea: usersV2.specialtyArea,
      employer:      usersV2.employer,
    })
    .from(usersV2)
    .where(eq(usersV2.id, userId))
    .limit(1);
  if (!row) return null;
  return {
    name:          row.name,
    npStatus:      toNpStatus(row.npStatus),
    specialtyArea: row.specialtyArea?.trim() || null,
    employer:      row.employer?.trim() || null,
  };
}

async function cpdYear(userId: string, year: number): Promise<CvCpdYear> {
  const [total, npSpecific, entries] = await Promise.all([
    totalHoursForYear(userId, year),
    npSpecificHoursForYear(userId, year),
    listEntriesForExport(userId, year),
  ]);
  return { year, total, npSpecific, entries };
}

/** The data for the chosen sections; unchosen sections are null and not queried. */
export async function loadCvData(userId: string, selection: CvSelection, now: Date = new Date()): Promise<CvData> {
  const year = currentRegistrationYear(now);
  const [profile, practice, cpd, cases] = await Promise.all([
    selection.profile ? cvProfile(userId) : null,
    selection.practice
      ? Promise.all([listPracticeEntriesForExport(userId), practiceTotalsByCategory(userId)])
          .then(([entries, totals]) => ({ entries, totals }))
      : null,
    selection.cpd ? Promise.all([cpdYear(userId, year), cpdYear(userId, year - 1)]) : null,
    selection.cases ? listCaseEntriesForExport(userId) : null,
  ]);
  return { profile, practice, cpd, cases };
}
