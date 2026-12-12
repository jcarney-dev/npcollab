// Patient-identifier screening for the reflective case log.
// Client-safe and pure: no database or logging imports here.
//
// The case log is a reflective journal about the member's own learning, never
// a patient record. Every free-text field is screened on the server before it
// is saved, and an entry that looks like it holds a patient identifier is
// rejected. The error names the field and the kind of problem only: the
// matched text is never echoed back, and never logged.
//
// What this can catch: email addresses, full dates (d/m/yyyy, d/m/yy, ISO
// yyyy-mm-dd, with / . or - between the parts), Australian phone numbers,
// Medicare-style numbers, runs of 10 or more digits, and a patient title
// (Mr, Mrs, Ms, Miss, Master) followed by a capitalised word. Dr and Prof are
// left alone, because members mention colleagues.
//
// What it can't catch: names and initials on their own. The form says so,
// and the member is responsible for leaving them out.

export type IdentifierKind = 'email' | 'date' | 'phone' | 'medicare' | 'long_number' | 'patient_title';

interface IdentifierRule {
  kind: IdentifierKind;
  pattern: RegExp;
}

// Order matters only for which kind is reported when several match.
const RULES: IdentifierRule[] = [
  { kind: 'email', pattern: /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/i },

  // d/m/yyyy or d/m/yy (also with . or -): could be a date of birth.
  { kind: 'date', pattern: /(?<![\d/.])(?:0?[1-9]|[12]\d|3[01])([/.-])(?:0?[1-9]|1[0-2])\1(?:\d{4}|\d{2})(?![/.-]?\d)/ },
  // yyyy-mm-dd (also with / or .)
  { kind: 'date', pattern: /(?<!\d)(?:19|20)\d{2}([/.-])(?:0?[1-9]|1[0-2])\1(?:0?[1-9]|[12]\d|3[01])(?!\d)/ },

  // Australian mobiles: 04xx xxx xxx, +61 4xx xxx xxx
  { kind: 'phone', pattern: /(?<!\d)(?:\+?61[\s-]?|0)4\d{2}[\s-]?\d{3}[\s-]?\d{3}(?!\d)/ },
  // Australian landlines: 0x xxxx xxxx, (0x) xxxx xxxx, +61 x xxxx xxxx
  { kind: 'phone', pattern: /(?<!\d)0[2378][\s-]?\d{4}[\s-]?\d{4}(?!\d)/ },
  { kind: 'phone', pattern: /\(0[2378]\)\s?\d{4}[\s-]?\d{4}(?!\d)/ },
  { kind: 'phone', pattern: /(?<!\d)\+?61[\s-]?(?:\(0\)\s?)?[2378][\s-]?\d{4}[\s-]?\d{4}(?!\d)/ },

  // Medicare card numbers: 10 digits (11 with the reference number) starting
  // 2 to 6, often written 4-5-1.
  { kind: 'medicare', pattern: /(?<!\d)[2-6]\d{3}[\s-]?\d{5}[\s-]?\d(?:[\s-]?\d)?(?![\d])/ },

  // Any other run of 10 or more digits: hospital (UR/MRN), IHI and similar.
  { kind: 'long_number', pattern: /\d{10,}/ },

  // Patient titles followed by a capitalised word: "Mr Smith", "Mrs. J".
  // Case-sensitive, so "MS" (multiple sclerosis) and "MR" don't match.
  { kind: 'patient_title', pattern: /(?<![A-Za-z])(?:Mr|Mrs|Ms|Miss|Master)\.?\s+[A-Z]/ },
];

const KIND_DESCRIPTIONS: Record<IdentifierKind, string> = {
  email:         'looks like it contains an email address',
  date:          'looks like it contains a date of birth or another full date',
  phone:         'looks like it contains a phone number',
  medicare:      'looks like it contains a Medicare number',
  long_number:   'looks like it contains an identifying number (10 or more digits), such as a hospital number',
  patient_title: 'looks like it contains a patient’s name (a title such as Mr or Mrs followed by a name)',
};

const KIND_ADVICE: Partial<Record<IdentifierKind, string>> = {
  date: 'Use the entry date field for the date, and leave dates out of the text.',
};

/**
 * Text as screened: Unicode-normalised (so full-width digits count as digits)
 * with zero-width characters removed (so they can't split a number).
 */
function normalise(text: string): string {
  return text.normalize('NFKC').replace(/[​-‍⁠﻿­]/g, '');
}

/** The first kind of likely identifier in the text, or null. Never returns the match itself. */
export function findIdentifier(text: string): IdentifierKind | null {
  if (!text) return null;
  const t = normalise(text);
  for (const rule of RULES) {
    if (rule.pattern.test(t)) return rule.kind;
  }
  return null;
}

/**
 * The field error for a kind of identifier, naming the field and the kind of
 * problem, for example "Reflection looks like it contains a phone number."
 * It never includes the matched text.
 */
export function identifierError(fieldLabel: string, kind: IdentifierKind): string {
  const advice = KIND_ADVICE[kind];
  return `${fieldLabel} ${KIND_DESCRIPTIONS[kind]}. Remove it before saving.${advice ? ` ${advice}` : ''}`;
}
