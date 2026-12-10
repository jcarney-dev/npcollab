// CPD entries: values and helpers shared by server and client code.
// Client-safe: no database imports here (see lib/cpd.ts).

export const ACTIVITY_TYPES = [
  { value: 'online_learning',       label: 'Online learning' },
  { value: 'course_workshop',       label: 'Course or workshop' },
  { value: 'conference_seminar',    label: 'Conference or seminar' },
  { value: 'education_session',     label: 'In-service or education session' },
  { value: 'reading_review',        label: 'Reading or journal review' },
  { value: 'supervision_mentoring', label: 'Clinical supervision or mentoring' },
  { value: 'teaching_presenting',   label: 'Teaching or presenting' },
  { value: 'other',                 label: 'Other' },
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number]['value'];

export function activityTypeLabel(value: string): string {
  return ACTIVITY_TYPES.find(t => t.value === value)?.label ?? 'Other';
}

export const TITLE_MAX = 200;
export const PROVIDER_MAX = 200;
export const NOTES_MAX = 1000;
export const HOURS_MIN = 0.01;
export const HOURS_MAX = 100;

export const PATIENT_INFO_NOTICE = 'Do not enter patient information.';

/** Field values and errors passed back to the entry form. */
export interface CpdFormValues {
  title: string;
  activityType: string;
  activityDate: string;
  hours: string;
  provider: string;
  notes: string;
  /** Counts towards the additional NP hours (endorsed NPs only see this). */
  npSpecific: boolean;
}

export type CpdFormErrors = Partial<Record<Exclude<keyof CpdFormValues, 'npSpecific'>, string>>;

export const NP_SPECIFIC_LABEL =
  'Counts towards the 10 additional NP hours (prescribing and administering medicines, diagnostic investigations, consultation, referral)';

export interface CpdFormState {
  values: CpdFormValues;
  errors: CpdFormErrors;
  message: string | null;
  /** Increases on every returned state, so the form remounts with the returned values. */
  attempt: number;
}

/** "1.50" -> "1.5", "2.00" -> "2", "12.25" -> "12.25" */
export function formatHours(hours: string | number): string {
  const n = typeof hours === 'number' ? hours : Number(hours);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('en-AU', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-10" -> "10 Dec 2026", without going through a time zone. */
export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
