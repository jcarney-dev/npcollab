// Self-declared registration status (users_v2.np_status).
// Client-safe: no database imports here.
//
// This is not np_endorsement: that field holds the member's clinical area.
// The values must match the users_v2_np_status_values CHECK in
// drizzle/0017_record_practice.sql.

export const NP_STATUSES = [
  { value: 'endorsed_np',                label: 'Endorsed nurse practitioner' },
  { value: 'np_student_or_transitional', label: 'NP student or transitional NP' },
  { value: 'rn_working_towards',         label: 'RN working towards endorsement' },
  { value: 'other',                      label: 'Other' },
] as const;

export type NpStatus = (typeof NP_STATUSES)[number]['value'];

export function isNpStatus(value: unknown): value is NpStatus {
  return typeof value === 'string' && NP_STATUSES.some(s => s.value === value);
}

/** The member's status as stored, or null for anything unknown. */
export function toNpStatus(value: unknown): NpStatus | null {
  return isNpStatus(value) ? value : null;
}

/** Statuses that see the endorsement progress card on /record. */
export function seesEndorsementProgress(status: NpStatus | null): boolean {
  return status === 'np_student_or_transitional' || status === 'rn_working_towards';
}
