// Reflective case log: values and helpers shared by server and client code.
// Client-safe: no database imports here (see lib/cases.ts).

import { NP_STANDARDS } from './record-rules';

export const CASE_TITLE_MAX = 200;
export const CASE_SETTING_MAX = 200;
export const CASE_SUMMARY_MAX = 1500;
export const CASE_REFLECTION_MAX = 1500;
export const CASE_LEARNING_MAX = 1000;
/** Earliest entry date accepted. */
export const CASE_MIN_DATE = '2000-01-01';

/** The free-text fields, their labels and limits, in form order. */
export const CASE_TEXT_FIELDS = [
  { name: 'title',      label: 'Title',            max: CASE_TITLE_MAX,      multiline: false },
  { name: 'setting',    label: 'Setting',          max: CASE_SETTING_MAX,    multiline: false },
  { name: 'summary',    label: 'Summary',          max: CASE_SUMMARY_MAX,    multiline: true },
  { name: 'reflection', label: 'Reflection',       max: CASE_REFLECTION_MAX, multiline: true },
  { name: 'learning',   label: 'Learning',         max: CASE_LEARNING_MAX,   multiline: true },
] as const;

export type CaseTextField = (typeof CASE_TEXT_FIELDS)[number]['name'];

export const CASE_LOG_TITLE = 'Reflective case log';
export const CASE_LOG_FOOTER = 'Self-reported reflective record. Contains no patient information.';

export const CASE_PRIVACY_WARNING =
  'This is a reflective journal about your own learning, not a patient record. Do not include ' +
  'names, dates of birth, addresses, Medicare or hospital numbers, initials or any detail that ' +
  'could identify a patient.';

export const CASE_PRIVACY_NAMES_NOTE =
  'Entries are checked for things like dates, phone numbers and long numbers, but names and ' +
  'initials can’t be detected. You are responsible for leaving them out.';

/** Field values and errors passed back to the case form. */
export interface CaseFormValues {
  entryDate: string;
  title: string;
  setting: string;
  summary: string;
  reflection: string;
  learning: string;
  standards: string[];
}

export type CaseFormErrors = Partial<Record<keyof CaseFormValues, string>>;

export interface CaseFormState {
  values: CaseFormValues;
  errors: CaseFormErrors;
  message: string | null;
  /** Increases on every returned state, so the form remounts with the returned values. */
  attempt: number;
}

export interface CoverageRow {
  key: string;
  count: number;
}

/**
 * Entries per standard, in standard order. An entry mapped to several
 * standards counts once under each of them.
 */
export function coverageCounts(entries: { standards: string[] }[]): CoverageRow[] {
  return NP_STANDARDS.map(s => ({
    key: s.key,
    count: entries.filter(e => e.standards.includes(s.key)).length,
  }));
}

/** Known standard keys in standard order, without duplicates or unknown values. */
export function orderedStandards(keys: string[]): string[] {
  return NP_STANDARDS.filter(s => keys.includes(s.key)).map(s => s.key);
}
