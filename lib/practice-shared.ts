// Practice entries: values and helpers shared by server and client code.
// Client-safe: no database imports here (see lib/practice.ts).

export const PRACTICE_CATEGORIES = [
  { value: 'general',  label: 'General nursing practice' },
  { value: 'advanced', label: 'Advanced practice' },
] as const;

export type PracticeCategory = (typeof PRACTICE_CATEGORIES)[number]['value'];

export function practiceCategoryLabel(value: string): string {
  return PRACTICE_CATEGORIES.find(c => c.value === value)?.label ?? 'General nursing practice';
}

export const WORKPLACE_MAX = 200;
export const ROLE_MAX = 200;
export const PRACTICE_NOTES_MAX = 1000;
export const PRACTICE_HOURS_MIN = 0.1;
export const PRACTICE_HOURS_MAX = 10000;
/** Earliest period start accepted. */
export const PRACTICE_MIN_DATE = '1970-01-01';

export const PRACTICE_WINDOW_NOTE = 'Periods that cross the window edge are counted in proportion to days.';

/** Field values and errors passed back to the practice form. */
export interface PracticeFormValues {
  workplace: string;
  role: string;
  periodStart: string;
  periodEnd: string;
  hours: string;
  category: string;
  notes: string;
}

export type PracticeFormErrors = Partial<Record<keyof PracticeFormValues, string>>;

export interface PracticeFormState {
  values: PracticeFormValues;
  errors: PracticeFormErrors;
  message: string | null;
  /** Increases on every returned state, so the form remounts with the returned values. */
  attempt: number;
}

// ── Dates and windows ───────────────────────────────────────────────────────

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 for a YYYY-MM-DD date, without going through a time zone. */
function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** Number of days from start to end, both included. */
export function inclusiveDays(start: string, end: string): number {
  return dayNumber(end) - dayNumber(start) + 1;
}

export interface PracticePeriod {
  periodStart: string;
  periodEnd: string;
  hours: string | number;
}

/**
 * Hours of one period that fall inside a window (inclusive dates). A period
 * wholly inside counts in full; one that crosses the window edge counts in
 * proportion to its days inside the window; one wholly outside counts 0.
 */
export function periodHoursInWindow(period: PracticePeriod, window: { start: string; end: string }): number {
  const hours = Number(period.hours);
  if (!Number.isFinite(hours) || hours <= 0) return 0;
  const periodDays = inclusiveDays(period.periodStart, period.periodEnd);
  if (periodDays <= 0) return 0;
  const from = period.periodStart > window.start ? period.periodStart : window.start;
  const to = period.periodEnd < window.end ? period.periodEnd : window.end;
  const inside = inclusiveDays(from, to);
  if (inside <= 0) return 0;
  return inside >= periodDays ? hours : (hours * inside) / periodDays;
}

/** Sum of periodHoursInWindow over all periods, unrounded. */
export function hoursInWindow(periods: PracticePeriod[], window: { start: string; end: string }): number {
  return periods.reduce((sum, p) => sum + periodHoursInWindow(p, window), 0);
}

/** Decimal places stored for practice hours (numeric(7,1)). */
export const PRACTICE_HOURS_DECIMALS = 1;

/** Hours to one decimal place: 1234.56 -> "1,234.6", 450 -> "450". */
export function formatPracticeHours(hours: string | number): string {
  const n = typeof hours === 'number' ? hours : Number(hours);
  if (!Number.isFinite(n)) return '0';
  return (Math.round(n * 10) / 10).toLocaleString('en-AU', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}
