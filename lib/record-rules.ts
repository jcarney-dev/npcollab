// Regulatory figures and registration-year rules for the Record space.
//
// Every regulatory figure lives here, and only here, as a named constant with
// its source. A figure is shown to members as a target only once verifiedOn is
// set. Until then the UI shows "Target not yet verified".
//
// Do not fill in a value from memory. Jason supplies each verified figure with
// its source link and the date it was checked (YYYY-MM-DD).

import type { NpStatus } from './np-status';

export interface RegulatoryFigure {
  /** The figure itself, or null until it has been supplied. */
  value: number | null;
  /** Public page the figure was taken from. */
  sourceUrl: string | null;
  /** Date the figure was checked against sourceUrl (YYYY-MM-DD), or null. */
  verifiedOn: string | null;
}

/** CPD hours per registration year required of every nurse and midwife. */
export const GENERAL_CPD_HOURS: RegulatoryFigure = {
  value: 20,
  sourceUrl: 'https://www.nursingmidwiferyboard.gov.au/Registration-Standards/Understanding-CPD-for-nurses-and-midwives',
  verifiedOn: '2026-12-11',
};

/**
 * Additional CPD hours per registration year for an endorsed nurse
 * practitioner, on top of GENERAL_CPD_HOURS.
 */
export const NP_ADDITIONAL_CPD_HOURS: RegulatoryFigure = {
  value: 10,
  sourceUrl: 'https://www.nursingmidwiferyboard.gov.au/Codes-Guidelines-Statements/Codes-Guidelines/Safety-and-quality-guidelines-for-nurse-practitioners',
  verifiedOn: '2026-12-11',
};

/**
 * Whether the member has declared themselves an endorsed nurse practitioner,
 * from users_v2.np_status (self-declared on /profile/edit).
 *
 * users_v2.np_endorsement can't say this: it holds a clinical area that every
 * applicant fills in, including transitional NPs, NP students and RNs working
 * towards endorsement. A null status (not yet set) is not endorsed, so it
 * keeps the general target.
 */
export function isEndorsedNp(status: NpStatus | null): boolean {
  return status === 'endorsed_np';
}

/**
 * Annual CPD hours target: GENERAL_CPD_HOURS, plus NP_ADDITIONAL_CPD_HOURS
 * for an endorsed NP. Null if any figure it needs is unverified, in which case
 * the UI shows TARGET_NOT_VERIFIED.
 */
export function annualCpdHoursTarget(endorsedNp: boolean): number | null {
  const general = verifiedValue(GENERAL_CPD_HOURS);
  if (general === null) return null;
  if (!endorsedNp) return general;
  const additional = verifiedValue(NP_ADDITIONAL_CPD_HOURS);
  return additional === null ? null : general + additional;
}

/** A figure counts only when it has a value and a verification date. */
export function verifiedValue(figure: RegulatoryFigure): number | null {
  return figure.verifiedOn && figure.value !== null ? figure.value : null;
}

export const TARGET_NOT_VERIFIED = 'Target not yet verified';

// ── Practice hours ──────────────────────────────────────────────────────────

/** A practice-hours figure measured over a rolling window of whole years. */
export interface WindowedFigure extends RegulatoryFigure {
  /** Length of the window, in years, ending today. */
  windowYears: number;
}

const RECENCY_STANDARD_URL = 'https://www.nursingmidwiferyboard.gov.au/Registration-Standards/Recency-of-practice';

/**
 * Recency of practice: hours of practice within the window. NMBA Registration
 * standard: Recency of practice, effective 1 June 2016, page 2 (a minimum of
 * 450 hours of practice within the past five years).
 */
export const RECENCY_HOURS: WindowedFigure = {
  value: 450,
  windowYears: 5,
  sourceUrl: RECENCY_STANDARD_URL,
  verifiedOn: '2026-12-12',
};

/**
 * Years to keep records of practice in case of audit, from the same recency
 * of practice standard.
 */
export const RECENCY_RECORD_KEEPING_YEARS: RegulatoryFigure = {
  value: 5,
  sourceUrl: RECENCY_STANDARD_URL,
  verifiedOn: '2026-12-12',
};

/**
 * Advanced practice hours within the window, for applying for endorsement as
 * a nurse practitioner.
 */
export const ENDORSEMENT_ADVANCED_HOURS: WindowedFigure = {
  value: 5000,
  windowYears: 6,
  sourceUrl: 'https://www.nursingmidwiferyboard.gov.au/Codes-Guidelines-Statements/Codes-Guidelines/Guidelines-on-endorsement-as-a-nurse-practitioner',
  verifiedOn: '2026-12-11',
};

const DAY_MS = 86_400_000;

/**
 * The rolling window of `years` years ending on `today` (inclusive dates,
 * YYYY-MM-DD). It starts the day after the same date `years` years earlier,
 * so it is exactly `years` years long: on 11 Dec 2026 a 5-year window is
 * 12 Dec 2021 to 11 Dec 2026. When today is 29 February and that date doesn't
 * exist in the earlier year, 28 February is used, so the window starts on
 * 1 March.
 */
export function windowRange(years: number, today: string): { start: string; end: string } {
  const [y, m, d] = today.split('-').map(Number);
  const startYear = y - years;
  const lastDay = new Date(Date.UTC(startYear, m, 0)).getUTCDate();
  const anniversary = Date.UTC(startYear, m - 1, Math.min(d, lastDay));
  const start = new Date(anniversary + DAY_MS).toISOString().slice(0, 10);
  return { start, end: today };
}

// ── Registration year ────────────────────────────────────────────────────────
// The registration year runs 1 June to 31 May. A year is named by the calendar
// year it starts in: 2026 means 1 June 2026 to 31 May 2027.

/** Time zone used for "today" and for dating module completions. */
export const RECORD_TIME_ZONE = 'Australia/Sydney';

const REG_YEAR_START_MONTH = 6; // June
const REG_YEAR_START_DAY = 1;

/** Today's date in RECORD_TIME_ZONE as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: RECORD_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** The registration year (by start year) that a YYYY-MM-DD date falls in. */
export function registrationYearOf(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const startsThisYear = m > REG_YEAR_START_MONTH || (m === REG_YEAR_START_MONTH && d >= REG_YEAR_START_DAY);
  return startsThisYear ? y : y - 1;
}

export function currentRegistrationYear(now: Date = new Date()): number {
  return registrationYearOf(todayIso(now));
}

/** First and last day (inclusive, YYYY-MM-DD) of a registration year. */
export function registrationYearRange(startYear: number): { start: string; end: string } {
  return { start: `${startYear}-06-01`, end: `${startYear + 1}-05-31` };
}

/** "2026–27" */
export function registrationYearLabel(startYear: number): string {
  return `${startYear}–${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/** "1 June 2026 to 31 May 2027" */
export function registrationYearLongLabel(startYear: number): string {
  return `1 June ${startYear} to 31 May ${startYear + 1}`;
}

/**
 * Parses a ?year= value. Returns the year when it is a plain four-digit year
 * within a sensible range, otherwise null.
 */
export function parseRegistrationYear(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{4}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 2000 && n <= 2100 ? n : null;
}

// ── NP standards for practice (case log mapping) ────────────────────────────

/**
 * NMBA Nurse practitioner standards for practice, as published on the web
 * page below (fetched 2026-12-12, "Page reviewed 11/09/2025"). The names are
 * copied from that page's headings, not written from memory.
 *
 * verifiedOn stays null until Jason confirms the wording against the PDF.
 * Until then the picker says the wording is not yet verified.
 *
 * Keys are stored in case_entries.standards: never change or reuse a key.
 * If the NMBA replaces the standards, add new keys rather than renaming.
 */
export const NP_STANDARDS_SOURCE: { sourceUrl: string; verifiedOn: string | null } = {
  sourceUrl: 'https://www.nursingmidwiferyboard.gov.au/Codes-Guidelines-Statements/Professional-standards/nurse-practitioner-standards-of-practice.aspx',
  verifiedOn: null,
};

export interface NpStandard {
  /** Stored value. */
  key: string;
  /** "Standard 1": the short label used in badges and the coverage summary. */
  shortLabel: string;
  /** The standard's name as published. */
  name: string;
}

export const NP_STANDARDS: readonly NpStandard[] = [
  { key: 'np_std_1', shortLabel: 'Standard 1', name: 'Assesses using diagnostic capability' },
  { key: 'np_std_2', shortLabel: 'Standard 2', name: 'Plans care and engages others' },
  { key: 'np_std_3', shortLabel: 'Standard 3', name: 'Prescribes and implements therapeutic interventions' },
  { key: 'np_std_4', shortLabel: 'Standard 4', name: 'Supports health systems' },
];

export const NP_STANDARDS_NOT_VERIFIED = 'Standard wording not yet verified against the NMBA document';

export function isNpStandardKey(value: unknown): value is string {
  return typeof value === 'string' && NP_STANDARDS.some(s => s.key === value);
}

/** "Standard 1: Assesses using diagnostic capability", or the key if unknown. */
export function npStandardLabel(key: string): string {
  const s = NP_STANDARDS.find(x => x.key === key);
  return s ? `${s.shortLabel}: ${s.name}` : key;
}

export function npStandardShortLabel(key: string): string {
  return NP_STANDARDS.find(x => x.key === key)?.shortLabel ?? key;
}
