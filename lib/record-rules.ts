// Regulatory figures and registration-year rules for the Record space.
//
// Every regulatory figure lives here, and only here, as a named constant with
// its source. A figure is shown to members as a target only once verifiedOn is
// set. Until then the UI shows "Target not yet verified".
//
// Do not fill in a value from memory. Jason supplies each verified figure with
// its source link and the date it was checked (YYYY-MM-DD).

export interface RegulatoryFigure {
  /** The figure itself, or null until it has been supplied. */
  value: number | null;
  /** Public page the figure was taken from. */
  sourceUrl: string | null;
  /** Date the figure was checked against sourceUrl (YYYY-MM-DD), or null. */
  verifiedOn: string | null;
}

/** Minimum CPD hours per registration year for a nurse practitioner. */
export const ANNUAL_CPD_HOURS_TARGET: RegulatoryFigure = {
  value: null,
  sourceUrl: null,
  verifiedOn: null,
};

/** A figure counts only when it has a value and a verification date. */
export function verifiedValue(figure: RegulatoryFigure): number | null {
  return figure.verifiedOn && figure.value !== null ? figure.value : null;
}

export const TARGET_NOT_VERIFIED = 'Target not yet verified';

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
