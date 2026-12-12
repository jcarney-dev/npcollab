// CV export: section choices, shared by the /record/cv page and the PDF route.
// Client-safe: no database imports here (see lib/cv.ts).

export const CV_TITLE = 'Curriculum vitae';
export const CV_FOOTER = 'Self-reported, not an employer-signed Statement of Service';

export const CV_SECTIONS = [
  { key: 'profile',  label: 'Profile details',  hint: 'Name, registration status (self-declared), specialty and employer from your profile.' },
  { key: 'practice', label: 'Practice history', hint: 'Every practice entry, with totals by category.' },
  { key: 'cpd',      label: 'CPD summary',      hint: 'Hours and activities for the current and previous registration years.' },
  { key: 'cases',    label: 'Reflective case log', hint: 'Dates, titles and standards only.' },
] as const;

export type CvSectionKey = (typeof CV_SECTIONS)[number]['key'];

export interface CvSelection {
  profile: boolean;
  practice: boolean;
  cpd: boolean;
  cases: boolean;
  /** Full case text (summary, reflection, learning). Only with cases. */
  caseText: boolean;
}

/**
 * Reads the ticked sections from query parameters (each "1" when ticked).
 * Ticking full case text also includes the case log.
 */
export function parseCvSelection(get: (name: string) => string | null): CvSelection {
  const on = (name: string) => get(name) === '1';
  const caseText = on('caseText');
  return {
    profile:  on('profile'),
    practice: on('practice'),
    cpd:      on('cpd'),
    cases:    on('cases') || caseText,
    caseText,
  };
}

export function hasAnySection(s: CvSelection): boolean {
  return s.profile || s.practice || s.cpd || s.cases;
}
